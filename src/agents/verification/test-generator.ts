import { z } from "zod";
import { generateStructuredOutput } from "@/lib/gemini/structured";

export const generatedTestSchema = z.object({
  fileName: z.string().min(1),
  code: z.string().min(1),
  explanation: z.string().min(1),
});

export type GeneratedPlaywrightTest = z.infer<typeof generatedTestSchema>;

export async function generatePlaywrightRegressionTest(params: {
  url: string;
  goal: string;
}): Promise<GeneratedPlaywrightTest> {
  const { data } = await generateStructuredOutput({
    schema: generatedTestSchema,
    modelRole: "fast",
    systemInstruction:
      "You are a Senior QA Automation Engineer. Generate a clean, self-contained Playwright Test (@playwright/test) TypeScript file that verifies the user's goal on the specified URL, including zero console/pageerror assertions.",
    userPrompt:
      'Return JSON matching { "fileName": "regression.spec.ts", "code": string, "explanation": string }.',
    untrustedContext: params,
  });

  return data;
}
