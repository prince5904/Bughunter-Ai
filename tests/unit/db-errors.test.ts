import { describe, expect, it } from "vitest";
import { handleDatabaseError } from "@/lib/db/errors";
import { AppError } from "@/lib/errors";

describe("Database error handling", () => {
  it("maps PostgreSQL unique violation (23505) to 409 CONFLICT", () => {
    expect(() =>
      handleDatabaseError({ code: "23505", constraint: "users_email_unique" }, "createUser")
    ).toThrow(AppError);

    try {
      handleDatabaseError({ code: "23505" }, "createUser");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe("CONFLICT");
    }
  });

  it("maps PostgreSQL foreign key violation (23503) to 400 BAD_REQUEST", () => {
    try {
      handleDatabaseError({ cause: { code: "23503" } }, "createScan");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe("BAD_REQUEST");
    }
  });

  it("maps invalid UUID format (22P02) to 400 VALIDATION_ERROR", () => {
    try {
      handleDatabaseError({ code: "22P02" }, "getProject");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe("VALIDATION_ERROR");
    }
  });

  it("rethrows existing AppError instances unchanged", () => {
    const existing = new AppError("NOT_FOUND", "Project not found", 404);
    expect(() => handleDatabaseError(existing, "test")).toThrow(existing);
  });
});
