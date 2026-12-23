import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import {
  detectFramework,
  isPermittedSourcePath,
  locateCandidateFilesForIssue,
} from "@/lib/github/repository";

const TEST_HEX_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("GitHub Integration & Repository Security", () => {
  it("encrypts and decrypts OAuth tokens with AES-256-GCM and rejects tampering", () => {
    const token = "gho_example_secret_token_12345";
    const encrypted = encryptSecret(token, TEST_HEX_KEY);
    expect(encrypted).not.toContain(token);
    expect(decryptSecret(encrypted, TEST_HEX_KEY)).toBe(token);

    const tampered = `${encrypted.slice(0, -2)}ff`;
    expect(() => decryptSecret(tampered, TEST_HEX_KEY)).toThrow();
  });

  it("blocks sensitive files like .env, .pem, .key, and path traversal", () => {
    expect(isPermittedSourcePath(".env")).toBe(false);
    expect(isPermittedSourcePath(".env.local")).toBe(false);
    expect(isPermittedSourcePath("certs/server.pem")).toBe(false);
    expect(isPermittedSourcePath("../secrets.json")).toBe(false);
    expect(isPermittedSourcePath("src/app/page.tsx")).toBe(true);
  });

  it("detects Next.js App Router, Vite + React, and static HTML/CSS/JS projects", () => {
    const nextAnalysis = detectFramework(
      JSON.stringify({ dependencies: { next: "15.0.0", react: "19.0.0" } }),
      ["src/app/page.tsx", "tsconfig.json"]
    );
    expect(nextAnalysis.framework).toBe("Next.js");
    expect(nextAnalysis.routerType).toBe("app-router");
    expect(nextAnalysis.hasTypeScript).toBe(true);

    const viteAnalysis = detectFramework(
      JSON.stringify({ devDependencies: { vite: "6.0.0" }, dependencies: { react: "18.0.0" } }),
      ["src/main.jsx"]
    );
    expect(viteAnalysis.framework).toBe("Vite + React");

    const staticAnalysis = detectFramework(null, ["index.html", "styles.css"]);
    expect(staticAnalysis.framework).toBe("HTML/CSS/JavaScript");
  });

  it("locates relevant candidate source files for detected issues", () => {
    const files = [
      "src/app/page.tsx",
      "src/app/pricing/page.tsx",
      "next.config.ts",
      ".env.local",
    ];
    const pricingCandidates = locateCandidateFilesForIssue(
      files,
      "https://example.com/pricing",
      "functional"
    );
    expect(pricingCandidates[0]).toBe("src/app/pricing/page.tsx");
    expect(pricingCandidates).not.toContain(".env.local");

    const secCandidates = locateCandidateFilesForIssue(
      files,
      "https://example.com/",
      "security"
    );
    expect(secCandidates).toContain("next.config.ts");
  });
});
