import { AppError } from "@/lib/errors";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

export function assertRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): void {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    throw new AppError(
      "RATE_LIMITED",
      `Rate limit exceeded (${maxRequests} requests per ${Math.round(windowMs / 1000)}s). Please try again later.`,
      429
    );
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
}

export function resetRateLimitsForTest(): void {
  buckets.clear();
}
