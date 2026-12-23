import { describe, expect, it } from "vitest";
import { isBlockedIp, validatePublicUrl } from "@/lib/security/ssrf";

describe("SSRF IP & URL protection", () => {
  it("blocks private, loopback, link-local, and cloud metadata IPv4 addresses", () => {
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("10.0.0.1")).toBe(true);
    expect(isBlockedIp("172.16.0.1")).toBe(true);
    expect(isBlockedIp("192.168.1.1")).toBe(true);
    expect(isBlockedIp("169.254.169.254")).toBe(true);
    expect(isBlockedIp("100.64.0.1")).toBe(true);
    expect(isBlockedIp("0.0.0.0")).toBe(true);
  });

  it("blocks loopback, ULA, link-local, and IPv4-mapped IPv6 addresses", () => {
    expect(isBlockedIp("::1")).toBe(true);
    expect(isBlockedIp("::")).toBe(true);
    expect(isBlockedIp("fc00::1")).toBe(true);
    expect(isBlockedIp("fd12::1")).toBe(true);
    expect(isBlockedIp("fe80::1")).toBe(true);
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIp("::ffff:169.254.169.254")).toBe(true);
  });

  it("allows globally routable public IPs", () => {
    expect(isBlockedIp("93.184.216.34")).toBe(false);
    expect(isBlockedIp("1.1.1.1")).toBe(false);
    expect(isBlockedIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(false);
  });

  it("rejects non-http(s) schemes and localhost URLs", async () => {
    await expect(validatePublicUrl("file:///etc/passwd")).rejects.toThrow(/Only http and https/);
    await expect(validatePublicUrl("http://localhost:3000")).rejects.toThrow(/not permitted/);
    await expect(validatePublicUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow(/blocked/);
  });
});
