import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { getEnv } from "@/lib/validation/env";

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (cachedDb) return cachedDb;

  const databaseUrl = getEnv().DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
  }

  const client = neon(databaseUrl);
  cachedDb = drizzle(client, { schema });
  return cachedDb;
}

export async function checkDatabaseConnection(): Promise<"connected" | "unconfigured" | "error"> {
  const databaseUrl = getEnv().DATABASE_URL;
  if (!databaseUrl) return "unconfigured";

  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return "connected";
  } catch {
    return "error";
  }
}
