import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertScanOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { scans } from "@/lib/db/schema";
import { toErrorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    await assertScanOwner(id, user.id);

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const db = getDb();
        let closed = false;

        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        const safeClose = () => {
          if (closed) return;
          closed = true;
          clearInterval(interval);
          try {
            controller.close();
          } catch {
            // Already closed
          }
        };

        const interval = setInterval(async () => {
          if (req.signal.aborted) {
            safeClose();
            return;
          }

          try {
            const [current] = await db
              .select()
              .from(scans)
              .where(eq(scans.id, id))
              .limit(1);

            if (!current) {
              safeClose();
              return;
            }

            send("progress", {
              id: current.id,
              status: current.status,
              pagesScanned: current.pagesScanned,
              totalIssues: current.totalIssues,
              healthScore: current.healthScore,
            });

            if (
              current.status === "completed" ||
              current.status === "failed" ||
              current.status === "cancelled"
            ) {
              safeClose();
            }
          } catch {
            safeClose();
          }
        }, 1500);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
