import { createDetectedIssue, type DetectedIssue } from "./types";

const REQUIRED_SECURITY_HEADERS: Array<{
  header: string;
  severity: "high" | "medium" | "low";
  recommendation: string;
}> = [
  {
    header: "content-security-policy",
    severity: "medium",
    recommendation: "Configure a Content-Security-Policy header to mitigate XSS and data injection.",
  },
  {
    header: "strict-transport-security",
    severity: "medium",
    recommendation: "Enable HSTS (Strict-Transport-Security) over HTTPS responses.",
  },
  {
    header: "x-frame-options",
    severity: "low",
    recommendation: "Set X-Frame-Options: DENY or SAMEORIGIN (or CSP frame-ancestors) to prevent clickjacking.",
  },
  {
    header: "x-content-type-options",
    severity: "low",
    recommendation: "Set X-Content-Type-Options: nosniff to prevent MIME-type sniffing.",
  },
  {
    header: "referrer-policy",
    severity: "low",
    recommendation: "Set Referrer-Policy: strict-origin-when-cross-origin.",
  },
];

const SENSITIVE_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "AWS Access Key ID", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Stripe Live Secret Key", regex: /\bsk_live_[0-9a-zA-Z]{24,}\b/ },
  { name: "GitHub Personal Access Token", regex: /\bghp_[0-9a-zA-Z]{36}\b/ },
  { name: "Private Key Block", regex: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
];

export function runSecurityConfigurationAgent(
  pageUrl: string,
  responseHeaders: Record<string, string>,
  htmlContent: string
): DetectedIssue[] {
  const findings: DetectedIssue[] = [];
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(responseHeaders)) {
    lowerHeaders[k.toLowerCase()] = v;
  }

  // 1. Insecure transport check
  if (pageUrl.startsWith("http://")) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "security",
        severity: "high",
        title: "Page served over insecure HTTP",
        description: "The page was served over unencrypted HTTP instead of HTTPS.",
        evidence: { additionalMetadata: { protocol: "http:" } },
        detectionMethod: "http-security-headers",
        confidence: 1.0,
        reproducible: true,
        suggestedNextAction: "Enforce HTTPS with a 301 redirect and enable HSTS.",
      })
    );
  }

  // 2. Passive security headers check
  for (const check of REQUIRED_SECURITY_HEADERS) {
    if (!lowerHeaders[check.header]) {
      findings.push(
        createDetectedIssue({
          pageUrl,
          category: "security",
          severity: check.severity,
          title: `Missing security header: ${check.header}`,
          description: `HTTP response did not include the "${check.header}" security header.`,
          evidence: { additionalMetadata: { missingHeader: check.header } },
          detectionMethod: "http-security-headers",
          confidence: 1.0,
          reproducible: true,
          suggestedNextAction: check.recommendation,
        })
      );
    }
  }

  // 3. Exposed source map reference check
  if (/sourceMappingURL=.*\.map/i.test(htmlContent)) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "security",
        severity: "low",
        title: "Exposed source map reference detected",
        description: "Delivered page content references a JavaScript/CSS source map (.map).",
        evidence: { additionalMetadata: { indicator: "sourceMappingURL" } },
        detectionMethod: "passive-content-scan",
        confidence: 0.85,
        reproducible: true,
        suggestedNextAction: "Disable public source maps in production builds or restrict access.",
      })
    );
  }

  // 4. Passive sensitive pattern detection
  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.regex.test(htmlContent)) {
      findings.push(
        createDetectedIssue({
          pageUrl,
          category: "security",
          severity: "critical",
          title: `Potential exposed secret in page content (${pattern.name})`,
          description: `Delivered page content matched a pattern for ${pattern.name}.`,
          evidence: { additionalMetadata: { patternName: pattern.name } },
          detectionMethod: "passive-content-scan",
          confidence: 0.9,
          reproducible: true,
          suggestedNextAction:
            "Immediately rotate the exposed credential and remove it from client-delivered bundles.",
        })
      );
    }
  }

  return findings;
}
