export interface RobotsRules {
  disallow: string[];
}

export function parseRobotsTxt(content: string): RobotsRules {
  const disallow: string[] = [];
  let inWildcardAgent = false;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (key === "user-agent") {
      inWildcardAgent = value === "*" || value.toLowerCase() === "bughunter";
    } else if (key === "disallow" && inWildcardAgent && value) {
      disallow.push(value);
    }
  }

  return { disallow };
}

export function isAllowedByRobots(url: string, rules: RobotsRules): boolean {
  try {
    const pathname = new URL(url).pathname;
    return !rules.disallow.some((prefix) => pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

export async function fetchRobotsTxt(origin: string, timeoutMs = 5000): Promise<RobotsRules> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${origin}/robots.txt`, {
      signal: controller.signal,
      redirect: "manual",
      headers: { "User-Agent": "BugHunterAI/0.1" },
    });
    clearTimeout(timer);

    if (!res.ok) return { disallow: [] };
    const text = await res.text();
    return parseRobotsTxt(text);
  } catch {
    return { disallow: [] };
  }
}
