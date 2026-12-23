import { getEnv } from "@/lib/validation/env";

export type GeminiModelRole = "default" | "fast" | "reasoning";

export function resolveGeminiModel(role: GeminiModelRole = "default"): string {
  const env = getEnv();
  const baseModel = env.GEMINI_MODEL;

  if (role === "fast") {
    return process.env.GEMINI_FAST_MODEL || baseModel;
  }
  if (role === "reasoning") {
    return process.env.GEMINI_REASONING_MODEL || baseModel;
  }
  return baseModel;
}
