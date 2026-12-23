const UNSUITABLE_PATH_PATTERNS = [
  /\/logout\b/i,
  /\/sign-?out\b/i,
  /\/log-?out\b/i,
  /\/delete\b/i,
  /\/destroy\b/i,
  /\/remove\b/i,
  /\/checkout\b/i,
  /\/payment\b/i,
  /\/billing\b/i,
  /\/unsubscribe\b/i,
];

const IGNORED_EXTENSIONS = new Set([
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".dmg",
  ".exe",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".mp4",
  ".mp3",
  ".woff",
  ".woff2",
  ".ttf",
  ".css",
  ".js",
]);

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
]);

export function normalizeUrl(rawUrl: string, baseUrl?: string): string | null {
  try {
    const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase();

    // Remove common tracking query parameters and sort remaining params
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();

    // Normalize trailing slash (keep "/" for root, strip for non-root paths)
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function isAllowedDomain(
  candidateUrl: string,
  rootHostname: string,
  approvedSubdomains: string[] = []
): boolean {
  try {
    const host = new URL(candidateUrl).hostname.toLowerCase();
    const root = rootHostname.toLowerCase();
    if (host === root) return true;
    return approvedSubdomains.some((sub) => host === sub.toLowerCase());
  } catch {
    return false;
  }
}

export function isUnsuitableUrl(candidateUrl: string): boolean {
  try {
    const parsed = new URL(candidateUrl);
    const pathname = parsed.pathname.toLowerCase();

    for (const ext of IGNORED_EXTENSIONS) {
      if (pathname.endsWith(ext)) return true;
    }

    for (const pattern of UNSUITABLE_PATH_PATTERNS) {
      if (pattern.test(pathname)) return true;
    }

    return false;
  } catch {
    return true;
  }
}
