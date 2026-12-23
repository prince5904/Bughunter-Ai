import { createGitHubClient } from "./client";

export interface AuthorizedRepoSummary {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  htmlUrl: string;
  canPush: boolean;
}

export interface RepositoryAnalysis {
  framework: string;
  languages: string[];
  routerType?: "app-router" | "pages-router" | "spa" | "static";
  hasTypeScript: boolean;
  keyDirectories: string[];
}

const BLOCKED_FILE_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /\.pem$/i,
  /\.key$/i,
  /id_rsa/i,
  /secrets?\.(json|ya?ml|toml)$/i,
];

export function isPermittedSourcePath(filePath: string): boolean {
  if (!filePath || filePath.includes("..")) return false;
  return !BLOCKED_FILE_PATTERNS.some((re) => re.test(filePath));
}

export function detectFramework(
  packageJsonRaw: string | null,
  filePaths: string[]
): RepositoryAnalysis {
  const hasTypeScript = filePaths.some((p) => p.endsWith(".ts") || p.endsWith(".tsx") || p === "tsconfig.json");
  const keyDirectories = Array.from(
    new Set(
      filePaths
        .map((p) => p.split("/")[0])
        .filter((d) => ["src", "app", "pages", "components", "public", "styles"].includes(d))
    )
  );

  let deps: Record<string, string> = {};
  if (packageJsonRaw) {
    try {
      const pkg = JSON.parse(packageJsonRaw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    } catch {
      // Ignore malformed package.json
    }
  }

  const languages = hasTypeScript ? ["TypeScript", "JavaScript"] : ["JavaScript"];

  if (deps["next"]) {
    const isAppRouter = filePaths.some(
      (p) => p.startsWith("app/") || p.startsWith("src/app/")
    );
    return {
      framework: "Next.js",
      languages,
      routerType: isAppRouter ? "app-router" : "pages-router",
      hasTypeScript,
      keyDirectories,
    };
  }

  if (deps["vite"] && deps["react"]) {
    return {
      framework: "Vite + React",
      languages,
      routerType: "spa",
      hasTypeScript,
      keyDirectories,
    };
  }

  if (deps["vite"]) {
    return {
      framework: "Vite",
      languages,
      routerType: "spa",
      hasTypeScript,
      keyDirectories,
    };
  }

  if (deps["react"]) {
    return {
      framework: "React",
      languages,
      routerType: "spa",
      hasTypeScript,
      keyDirectories,
    };
  }

  if (deps["nuxt"]) {
    return { framework: "Nuxt", languages, routerType: "app-router", hasTypeScript, keyDirectories };
  }

  if (deps["astro"]) {
    return { framework: "Astro", languages, routerType: "pages-router", hasTypeScript, keyDirectories };
  }

  if (filePaths.some((p) => p.endsWith(".html"))) {
    return {
      framework: "HTML/CSS/JavaScript",
      languages: ["HTML", "CSS", "JavaScript"],
      routerType: "static",
      hasTypeScript,
      keyDirectories,
    };
  }

  return {
    framework: "Unknown Web Project",
    languages,
    hasTypeScript,
    keyDirectories,
  };
}

export function locateCandidateFilesForIssue(
  filePaths: string[],
  pageUrl: string,
  category: string
): string[] {
  const permitted = filePaths.filter(isPermittedSourcePath);
  let pathname = "/";
  try {
    pathname = new URL(pageUrl).pathname;
  } catch {
    pathname = "/";
  }

  const segments = pathname.split("/").filter(Boolean);
  const scored = permitted
    .filter((p) => /\.(tsx?|jsx?|html|css|scss|mjs|cjs)$/.test(p))
    .map((filePath) => {
      let score = 0;
      const lower = filePath.toLowerCase();

      if (segments.length === 0 && (lower.endsWith("page.tsx") || lower.endsWith("index.html") || lower.endsWith("index.tsx"))) {
        score += 5;
      }
      for (const seg of segments) {
        if (lower.includes(seg.toLowerCase())) score += 4;
      }
      if (category === "security" && (lower.includes("next.config") || lower.includes("middleware"))) {
        score += 6;
      }
      if (category === "seo" && (lower.includes("layout.") || lower.includes("head") || lower.endsWith("index.html"))) {
        score += 5;
      }
      if (category === "ui" && (lower.endsWith(".css") || lower.includes("component"))) {
        score += 3;
      }
      return { filePath, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.filePath);

  return scored;
}

export async function listAuthorizedRepositories(
  accessToken: string
): Promise<AuthorizedRepoSummary[]> {
  const octokit = createGitHubClient(accessToken);
  const { data } = await octokit.repos.listForAuthenticatedUser({
    sort: "updated",
    per_page: 50,
    affiliation: "owner,collaborator,organization_member",
  });

  return data.map((repo) => ({
    id: repo.id,
    owner: repo.owner.login,
    name: repo.name,
    fullName: repo.full_name,
    defaultBranch: repo.default_branch,
    private: repo.private,
    htmlUrl: repo.html_url,
    canPush: Boolean(repo.permissions?.push),
  }));
}

export async function readPermittedSourceFile(
  accessToken: string,
  owner: string,
  repo: string,
  filePath: string,
  ref?: string
): Promise<string> {
  if (!isPermittedSourcePath(filePath)) {
    throw new Error(`Access to sensitive file path "${filePath}" is blocked`);
  }

  const octokit = createGitHubClient(accessToken);
  const { data } = await octokit.repos.getContent({
    owner,
    repo,
    path: filePath,
    ...(ref ? { ref } : {}),
  });

  if (Array.isArray(data) || data.type !== "file" || !data.content) {
    throw new Error(`Path "${filePath}" is not a readable file`);
  }

  const decoded = Buffer.from(data.content, "base64").toString("utf8");
  if (decoded.length > 100_000) {
    return decoded.slice(0, 100_000);
  }
  return decoded;
}

export async function analyzeRepository(
  accessToken: string,
  owner: string,
  repo: string
): Promise<{
  defaultBranch: string;
  analysis: RepositoryAnalysis;
  fileCount: number;
  samplePaths: string[];
}> {
  const octokit = createGitHubClient(accessToken);
  const { data: repoData } = await octokit.repos.get({ owner, repo });
  const defaultBranch = repoData.default_branch;

  const { data: treeData } = await octokit.git.getTree({
    owner,
    repo,
    tree_sha: defaultBranch,
    recursive: "1",
  });

  const filePaths = (treeData.tree ?? [])
    .filter((item) => item.type === "blob" && typeof item.path === "string")
    .map((item) => item.path as string);

  let packageJsonRaw: string | null = null;
  if (filePaths.includes("package.json")) {
    packageJsonRaw = await readPermittedSourceFile(
      accessToken,
      owner,
      repo,
      "package.json",
      defaultBranch
    ).catch(() => null);
  }

  const analysis = detectFramework(packageJsonRaw, filePaths);
  return {
    defaultBranch,
    analysis,
    fileCount: filePaths.length,
    samplePaths: filePaths.slice(0, 25),
  };
}
