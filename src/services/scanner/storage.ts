import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const STORAGE_ROOT = path.resolve(process.cwd(), ".storage", "screenshots");

export async function saveScreenshot(
  scanId: string,
  pageUrl: string,
  buffer: Buffer
): Promise<string> {
  const safeScanId = scanId.replace(/[^a-zA-Z0-9_-]/g, "");
  const hash = crypto.createHash("sha256").update(pageUrl).digest("hex").slice(0, 16);
  const dir = path.join(STORAGE_ROOT, safeScanId);
  await fs.mkdir(dir, { recursive: true });

  const fileName = `${hash}.png`;
  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, buffer);

  return `.storage/screenshots/${safeScanId}/${fileName}`;
}
