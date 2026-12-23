import type { Page } from "playwright";
import { createDetectedIssue, type DetectedIssue } from "./types";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
] as const;

export async function runUITestingAgent(
  page: Page,
  pageUrl: string
): Promise<DetectedIssue[]> {
  const findings: DetectedIssue[] = [];
  const originalViewport = page.viewportSize();

  try {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const metrics = await page.evaluate((viewportWidth) => {
        const docOverflow =
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;

        const outsideElements: string[] = [];
        const interactive = Array.from(
          document.querySelectorAll("a, button, input, img, h1, h2")
        ).slice(0, 80);

        for (const el of interactive) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (rect.right > viewportWidth + 4) {
            outsideElements.push(
              el.id ? `#${el.id}` : el.tagName.toLowerCase()
            );
            if (outsideElements.length >= 5) break;
          }
        }

        return {
          docOverflow,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          outsideElements,
        };
      }, vp.width);

      if (metrics.docOverflow) {
        findings.push(
          createDetectedIssue({
            pageUrl,
            category: "ui",
            severity: vp.name === "mobile" ? "high" : "medium",
            title: `Horizontal layout overflow on ${vp.name} viewport`,
            description: `Page scrollWidth (${metrics.scrollWidth}px) exceeds clientWidth (${metrics.clientWidth}px) at ${vp.width}x${vp.height}.`,
            evidence: {
              viewport: `${vp.name} (${vp.width}x${vp.height})`,
              selector: metrics.outsideElements[0] ?? "html",
              additionalMetadata: metrics,
            },
            detectionMethod: "playwright-ui-layout",
            confidence: 0.95,
            reproducible: true,
            suggestedNextAction:
              "Inspect overflowing containers and apply responsive max-width or overflow-x constraints.",
          })
        );
      }
    }
  } finally {
    if (originalViewport) {
      await page.setViewportSize(originalViewport).catch(() => {});
    }
  }

  return findings;
}
