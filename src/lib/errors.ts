import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg = "Validation failed", details?: unknown) =>
  new ApiError(400, "VALIDATION", msg, details);
export const unauthorized = (msg = "Authentication required") =>
  new ApiError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "Forbidden") => new ApiError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Not found") => new ApiError(404, "NOT_FOUND", msg);
export const conflict = (msg = "Conflict", details?: unknown) => new ApiError(409, "CONFLICT", msg, details);

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { ok: false, error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION",
          message: "Validation failed",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 400 },
    );
  }
  const e = err as { code?: number; name?: string };
  if (e?.code === 11000) {
    return NextResponse.json(
      { ok: false, error: { code: "CONFLICT", message: "A resource with the same unique value already exists" } },
      { status: 409 },
    );
  }
  if (e?.name === "CastError") {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "Invalid identifier" } },
      { status: 400 },
    );
  }
  console.error("[donezo] unhandled error", err);
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: "Internal server error" } },
    { status: 500 },
  );
}

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ ok: true, data, ...(meta ? { meta } : {}) }, { status });
}
