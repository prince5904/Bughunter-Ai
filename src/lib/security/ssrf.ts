import dns from "node:dns/promises";
import net from "node:net";
import { AppError } from "@/lib/errors";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
]);

const DNS_CACHE_TTL_MS = 60_000;
const verifiedHostCache = new Map<string, { allowed: boolean; expiresAt: number }>();

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (net.isIPv4(normalized)) {
    return isPrivateIPv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA fc00::/7
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // fe80::/10 link-local
    }
    if (normalized.startsWith("ff")) return true; // multicast
    const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped) {
      return isPrivateIPv4(v4Mapped[1]);
    }
    return false;
  }
  return true;
}

export interface UrlValidationOptions {
  /**
   * Test-only escape hatch for controlled local HTTP test fixtures.
   * Always rejected when NODE_ENV === "production".
   */
  allowLocalhostForTest?: boolean;
}

export async function validatePublicUrl(
  rawUrl: string,
  options: UrlValidationOptions = {}
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Invalid URL format", 400);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError("SSRF_BLOCKED", "Only http and https URLs are allowed", 400);
  }

  const allowLocalTest =
    options.allowLocalhostForTest === true && process.env.NODE_ENV === "test";

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (allowLocalTest && (hostname === "127.0.0.1" || hostname === "localhost")) {
    return parsed;
  }

  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new AppError("SSRF_BLOCKED", "Target hostname is not permitted", 400);
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new AppError("SSRF_BLOCKED", "Target IP address is in a blocked private or reserved range", 400);
    }
    return parsed;
  }

  const cached = verifiedHostCache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    if (!cached.allowed) {
      throw new AppError("SSRF_BLOCKED", "Target hostname resolves to a blocked IP address", 400);
    }
    return parsed;
  }

  let records: { address: string }[];
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new AppError("BAD_REQUEST", "Unable to resolve target hostname", 400);
  }

  const isBlocked = records.length === 0 || records.some((r) => isBlockedIp(r.address));
  verifiedHostCache.set(hostname, {
    allowed: !isBlocked,
    expiresAt: Date.now() + DNS_CACHE_TTL_MS,
  });

  if (isBlocked) {
    throw new AppError("SSRF_BLOCKED", "Target hostname resolves to a blocked IP address", 400);
  }

  return parsed;
}
