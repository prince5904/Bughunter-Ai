import { describe, expect, it } from "vitest";
import { assertRateLimit, resetRateLimitsForTest } from "@/lib/security/rate-limit";

describe("API Rate Limiter", () => {
  it("allows requests within the window and throws 429 when exceeded", () => {
    resetRateLimitsForTest();
    assertRateLimit("user:1", 2, 60_000);
    assertRateLimit("user:1", 2, 60_000);
    expect(() => assertRateLimit("user:1", 2, 60_000)).toThrow(/Rate limit exceeded/);
  });
});
