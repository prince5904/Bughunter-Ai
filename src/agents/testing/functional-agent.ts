import type { Page } from "playwright";
import { createDetectedIssue, type DetectedIssue } from "./types";

export async function runFunctionalTestingAgent(
  page: Page,
  pageUrl: string
): Promise<DetectedIssue[]> {
  const findings: DetectedIssue[] = [];

  const inspection = await page.evaluate(() => {
    // 1. Broken images
    const brokenImages = Array.from(document.querySelectorAll("img"))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => ({
        src: img.getAttribute("src") ?? "(missing src)",
        selector: img.id ? `#${img.id}` : `img[src="${img.getAttribute("src") ?? ""}"]`,
      }));

    // 2. Invalid navigation targets
    const invalidLinks = Array.from(document.querySelectorAll("a"))
      .filter((a) => {
        const href = a.getAttribute("href")?.trim();
        return href === "" || href === "javascript:void(0)" || href === "javascript:;";
      })
      .map((a) => ({
        text: (a.textContent ?? "").trim().slice(0, 60) || "(unnamed link)",
        href: a.getAttribute("href") ?? "",
        selector: a.id ? `#${a.id}` : "a",
      }));

    // 3. Forms with invalid configuration (e.g., empty inputs or invalid action scheme)
    const invalidForms = Array.from(document.querySelectorAll("form"))
      .filter((form) => {
        const action = form.getAttribute("action")?.trim() ?? "";
        const hasSubmit = Boolean(
          form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]')
        );
        return action.toLowerCase().startsWith("javascript:") || !hasSubmit;
      })
      .map((form, idx) => ({
        reason: (form.getAttribute("action") ?? "").toLowerCase().startsWith("javascript:")
          ? "Form uses javascript: action"
          : "Form has no submit button",
        selector: form.id ? `#${form.id}` : `form:nth-of-type(${idx + 1})`,
      }));

    return { brokenImages, invalidLinks, invalidForms };
  });

  for (const img of inspection.brokenImages) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "functional",
        severity: "medium",
        title: "Broken image failed to render",
        description: `Image source "${img.src}" failed to load (naturalWidth === 0).`,
        evidence: { selector: img.selector, additionalMetadata: { src: img.src } },
        detectionMethod: "playwright-functional",
        confidence: 0.98,
        reproducible: true,
        suggestedNextAction: "Verify the image asset path, CDN availability, and HTTP status.",
      })
    );
  }

  for (const link of inspection.invalidLinks) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "functional",
        severity: "low",
        title: "Invalid anchor navigation target",
        description: `Link "${link.text}" uses an invalid href ("${link.href}").`,
        evidence: { selector: link.selector, additionalMetadata: link },
        detectionMethod: "playwright-functional",
        confidence: 0.9,
        reproducible: true,
        suggestedNextAction:
          "Replace invalid href with a valid route URL or use a <button type='button'> for JS actions.",
      })
    );
  }

  for (const form of inspection.invalidForms) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "functional",
        severity: "medium",
        title: "Form configuration issue",
        description: form.reason,
        evidence: { selector: form.selector },
        detectionMethod: "playwright-functional",
        confidence: 0.9,
        reproducible: true,
        suggestedNextAction: "Ensure the form has a valid submit control and safe action handler.",
      })
    );
  }

  return findings;
}
