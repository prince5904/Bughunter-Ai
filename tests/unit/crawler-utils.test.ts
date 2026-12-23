import { describe, expect, it } from "vitest";
import {
  isAllowedDomain,
  isUnsuitableUrl,
  normalizeUrl,
} from "@/services/scanner/url-utils";
import { isAllowedByRobots, parseRobotsTxt } from "@/services/scanner/robots";

describe("Crawler URL utilities", () => {
  it("normalizes URLs by stripping hashes, tracking params, and trailing slashes", () => {
    expect(
      normalizeUrl("https://Example.com/about/?utm_source=x&b=2&a=1#section")
    ).toBe("https://example.com/about?a=1&b=2");
    expect(normalizeUrl("/pricing/", "https://example.com")).toBe(
      "https://example.com/pricing"
    );
    expect(normalizeUrl("mailto:test@example.com")).toBeNull();
  });

  it("enforces root domain and explicitly approved subdomains only", () => {
    expect(isAllowedDomain("https://example.com/a", "example.com")).toBe(true);
    expect(isAllowedDomain("https://docs.example.com/a", "example.com")).toBe(false);
    expect(
      isAllowedDomain("https://docs.example.com/a", "example.com", ["docs.example.com"])
    ).toBe(true);
    expect(isAllowedDomain("https://evil.com/a", "example.com")).toBe(false);
  });

  it("filters unsuitable logout, destructive, checkout, and binary asset URLs", () => {
    expect(isUnsuitableUrl("https://example.com/logout")).toBe(true);
    expect(isUnsuitableUrl("https://example.com/account/delete")).toBe(true);
    expect(isUnsuitableUrl("https://example.com/checkout/pay")).toBe(true);
    expect(isUnsuitableUrl("https://example.com/brochure.pdf")).toBe(true);
    expect(isUnsuitableUrl("https://example.com/features")).toBe(false);
  });

  it("parses robots.txt Disallow rules for wildcard user-agent", () => {
    const rules = parseRobotsTxt(`
      User-agent: *
      Disallow: /admin
      Disallow: /private/
    `);
    expect(isAllowedByRobots("https://example.com/admin/panel", rules)).toBe(false);
    expect(isAllowedByRobots("https://example.com/public", rules)).toBe(true);
  });
});
