import { describe, expect, it } from "vitest";
import {
  computeFileHash,
  generateUnifiedDiff,
  validatePatchSafety,
  type RepairPatchRecord,
} from "@/services/repair/patch-validator";

describe("AI Code Repair Patch Validator", () => {
  const originalCode = `<img src="/hero.png" />\n`;
  const modifiedCode = `<img src="/hero.png" alt="Hero banner" />\n`;

  function makeValidPatch(): RepairPatchRecord {
    return {
      issueId: "issue-1",
      repositoryId: "acme/web",
      filePath: "src/app/page.tsx",
      originalFileHash: computeFileHash(originalCode),
      originalCode,
      modifiedCode,
      unifiedDiff: generateUnifiedDiff("src/app/page.tsx", originalCode, modifiedCode),
      explanation: "Add missing alt attribute to hero image",
      potentialSideEffects: [],
      requiredTests: ["npm run typecheck"],
    };
  }

  it("accepts a safe patch when file hash matches and path is inside workspace", () => {
    const patch = makeValidPatch();
    const result = validatePatchSafety(patch, originalCode);
    expect(result.valid).toBe(true);
    expect(patch.unifiedDiff).toContain("--- a/src/app/page.tsx");
    expect(patch.unifiedDiff).toContain('+`<img src="/hero.png" alt="Hero banner" />`'.replace(/`/g, ""));
  });

  it("rejects stale patches when original file has changed", () => {
    const patch = makeValidPatch();
    const result = validatePatchSafety(patch, `<img src="/changed.png" />\n`);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("hash mismatch"))).toBe(true);
  });

  it("rejects path traversal and sensitive files", () => {
    const patch = { ...makeValidPatch(), filePath: "../.env" };
    const result = validatePatchSafety(patch, originalCode);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("outside the approved workspace"))).toBe(true);
  });

  it("rejects unsafe generated code introducing child_process or eval()", () => {
    const patch = {
      ...makeValidPatch(),
      modifiedCode: `import { exec } from "child_process";\nexec("rm -rf /");`,
    };
    const result = validatePatchSafety(patch, originalCode);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("child_process"))).toBe(true);
  });
});
