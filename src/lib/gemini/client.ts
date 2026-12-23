import { GoogleGenAI } from "@google/genai";
import { getEnv, requireEnv } from "@/lib/validation/env";

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (cachedClient) return cachedClient;
  const apiKey = requireEnv("GEMINI_API_KEY");
  cachedClient = new GoogleGenAI({ apiKey });
  return cachedClient;
}

export function getDefaultGeminiModel(): string {
  return getEnv().GEMINI_MODEL;
}
