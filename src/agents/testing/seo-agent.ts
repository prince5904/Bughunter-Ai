import type { Page } from "playwright";
import { createDetectedIssue, type DetectedIssue } from "./types";

export async function runSEOTestingAgent(
  page: Page,
  pageUrl: string
): Promise<DetectedIssue[]> {
  const findings: DetectedIssue[] = [];

  const seo = await page.evaluate(() => {
    const title = document.title?.trim() ?? "";
    const metaDesc =
      document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ?? "";
    const canonical =
      document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() ?? "";
    const h1Count = document.querySelectorAll("h1").length;
    const ogTitle =
      document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ?? "";

    return { title, metaDesc, canonical, h1Count, ogTitle };
  });

  if (!seo.title) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "seo",
        severity: "high",
        title: "Missing page <title> tag",
        description: "The page does not define a non-empty <title> element.",
        evidence: { selector: "head > title" },
        detectionMethod: "dom-seo",
        confidence: 1.0,
        reproducible: true,
        suggestedNextAction: "Add a unique, descriptive <title> (30–60 characters) to the page.",
      })
    );
  }

  if (!seo.metaDesc) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "seo",
        severity: "medium",
        title: "Missing meta description",
        description: 'The page is missing a <meta name="description"> tag.',
        evidence: { selector: 'meta[name="description"]' },
        detectionMethod: "dom-seo",
        confidence: 1.0,
        reproducible: true,
        suggestedNextAction: "Add a concise meta description (120–160 characters) summarizing the page.",
      })
    );
  }

  if (!seo.canonical) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "seo",
        severity: "low",
        title: "Missing canonical URL",
        description: 'The page does not specify a <link rel="canonical"> URL.',
        evidence: { selector: 'link[rel="canonical"]' },
        detectionMethod: "dom-seo",
        confidence: 0.95,
        reproducible: true,
        suggestedNextAction: "Add a self-referencing canonical link tag to prevent duplicate indexing.",
      })
    );
  }

  if (seo.h1Count === 0) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "seo",
        severity: "medium",
        title: "Missing primary <h1> heading",
        description: "The page contains no <h1> heading element.",
        evidence: { selector: "h1" },
        detectionMethod: "dom-seo",
        confidence: 1.0,
        reproducible: true,
        suggestedNextAction: "Add a single descriptive <h1> heading representing the main topic.",
      })
    );
  } else if (seo.h1Count > 1) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "seo",
        severity: "low",
        title: "Multiple <h1> headings detected",
        description: `Found ${seo.h1Count} <h1> elements on the page.`,
        evidence: { selector: "h1", additionalMetadata: { h1Count: seo.h1Count } },
        detectionMethod: "dom-seo",
        confidence: 0.9,
        reproducible: true,
        suggestedNextAction: "Use a single <h1> for the primary heading and <h2>–<h6> for subsections.",
      })
    );
  }

  return findings;
}
