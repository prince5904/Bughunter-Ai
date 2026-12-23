import { NextResponse } from "next/server";
import { checkDatabaseConnection } from "@/lib/db";
import { createLogger } from "@/lib/logger";

const log = createLogger("api:health");

export const dynamic = "force-dynamic";

export async function GET() {
  const dbStatus = await checkDatabaseConnection();
  const isHealthy = dbStatus !== "error";

  if (!isHealthy) {
    log.warn({ dbStatus }, "Health check reported database connectivity error");
  }

  return NextResponse.json(
    {
      data: {
        status: isHealthy ? "ok" : "degraded",
        service: "bughunter-ai",
        timestamp: new Date().toISOString(),
        checks: {
          database: dbStatus,
        },
      },
    },
    { status: isHealthy ? 200 : 503 }
  );
}
