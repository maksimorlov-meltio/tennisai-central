import type { Request, Response, NextFunction, RequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { verifyToken, bearerFrom } from "./auth/jwt";
import { env } from "./env";

/** Augment Express' Request with the authenticated user id. */
export interface AuthedRequest extends Request {
  userId?: string;
}

/** Success envelope — matches the frontend ApiResponse<T> contract. */
export function ok<T>(res: Response, data: T, message?: string, status = 200) {
  return res.status(status).json(message ? { data, message } : { data });
}

/** A domain error the route can throw to produce a specific status + message. */
export class HttpError extends Error {
  /** `code` is a stable name the client can translate by. */
  constructor(public status: number, message: string, public code?: string) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Wrap an async handler so a rejected promise flows to the error middleware
 * instead of hanging the request / crashing the process (Express 4).
 */
export function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** Require a valid Bearer token; sets req.userId. */
export const requireAuth: RequestHandler = (req: AuthedRequest, res, next) => {
  const userId = verifyToken(bearerFrom(req.headers.authorization));
  if (!userId) {
    res.status(401).json({ message: "Not authenticated" });
    return;
  }
  req.userId = userId;
  next();
};

/** Terminal error handler — always emits a parseable `{ message }` body. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) return;

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...(err.code ? { code: err.code } : {}) });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ message: "Invalid request data", issues: err.flatten() });
  }
  // body-parser failures. Without this they fall through to the generic 500
  // below, so a client that posts a 5 MB CSV to a 1 MB endpoint is told the
  // server broke rather than that their upload was too large.
  if (err && typeof err === "object" && "type" in err) {
    const type = (err as { type?: string }).type;
    if (type === "entity.too.large") {
      return res.status(413).json({ message: "Request body too large" });
    }
    if (type === "entity.parse.failed") {
      return res.status(400).json({ message: "Malformed request body" });
    }
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ message: "That record already exists" });
    if (err.code === "P2034") return res.status(409).json({ message: "Someone else changed this at the same time. Try again." });
    if (err.code === "P2025") return res.status(404).json({ message: "Not found" });
  }

  // Unexpected — log the real error server-side, never leak internals to the client.
  // Raw detail is exposed ONLY in local development; test and production get a
  // generic message so stack/DB internals never reach a real client.
  console.error("[error]", err);
  const message = env.nodeEnv === "development" ? String(err) : "Internal server error";
  return res.status(500).json({ message });
}
