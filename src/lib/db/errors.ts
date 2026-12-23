import { AppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

const log = createLogger("db:errors");

interface PgLikeError {
  code?: string;
  detail?: string;
  constraint?: string;
  cause?: PgLikeError;
}

function extractPgCode(err: unknown): PgLikeError | null {
  if (!err || typeof err !== "object") return null;
  const e = err as PgLikeError;
  if (typeof e.code === "string") return e;
  if (e.cause && typeof e.cause === "object" && typeof e.cause.code === "string") {
    return e.cause;
  }
  return null;
}

export function handleDatabaseError(err: unknown, context = "database operation"): never {
  if (err instanceof AppError) {
    throw err;
  }

  const pgErr = extractPgCode(err);
  if (pgErr?.code) {
    switch (pgErr.code) {
      case "23505": // unique_violation
        throw new AppError("CONFLICT", `Duplicate record during ${context}`, 409, {
          constraint: pgErr.constraint,
        });
      case "23503": // foreign_key_violation
        throw new AppError("BAD_REQUEST", `Referenced record not found during ${context}`, 400, {
          constraint: pgErr.constraint,
        });
      case "22P02": // invalid_text_representation (e.g., invalid UUID)
        throw new AppError("VALIDATION_ERROR", `Invalid identifier format during ${context}`, 400);
      case "23502": // not_null_violation
        throw new AppError("VALIDATION_ERROR", `Missing required field during ${context}`, 400);
      case "57P01": // admin_shutdown
      case "08006": // connection_failure
        log.error({ err, context }, "Database connection error");
        throw new AppError("SERVICE_UNAVAILABLE", "Database is temporarily unavailable", 503);
    }
  }

  log.error({ err, context }, "Unexpected database error");
  throw new AppError("INTERNAL_ERROR", `Database error during ${context}`, 500);
}
