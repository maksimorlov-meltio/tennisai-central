// ============================================================================
// A parent's account is READ-ONLY on everything that belongs to a player.
//
// Several write routes are gated by `assertCanActOnPlayer`, which a linked
// parent passes so that they can READ. Rather than find every such route (and
// hope the next one remembers), writes by an `observer` are refused here unless
// the path is on this list of things that are their own, or are money — which
// the player's per-person grant governs in ../finance/access.ts.
// Deny by default: a new write route is closed to parents until listed.
// ============================================================================

import type { RequestHandler } from "express";
import { bearerFrom, verifyToken } from "../auth/jwt";
import { HttpError } from "../http";
import { roleOf } from "./access";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Paths are relative to the `/api` mount. */
export const PARENT_WRITABLE: readonly RegExp[] = [
  /^\/auth(\/|$)/,
  /^\/me(\/|$)/, // own profile, onboarding, photo, calendar preferences
  /^\/connections(\/|$)/,
  /^\/notifications(\/|$)/,
  /^\/notification-preferences(\/|$)/,
  /^\/push(\/|$)/,
  /^\/hidden-tournaments(\/|$)/, // their own view of the catalogue
  /^\/players\/[^/]+\/finance(\/|$)/, // grant-gated
  /^\/finance(\/|$)/, // grant-gated
];

export const parentReadOnly: RequestHandler = async (req, _res, next) => {
  try {
    if (SAFE_METHODS.has(req.method)) return next();
    // Must read the header exactly as `requireAuth` does: a header this guard
    // cannot parse but requireAuth can ("Bearer", two spaces) walks past it.
    const userId = verifyToken(bearerFrom(req.headers.authorization));
    if (!userId) return next(); // the route's own requireAuth answers 401
    if ((await roleOf(userId)) !== "observer") return next();
    if (PARENT_WRITABLE.some((p) => p.test(req.path))) return next();
    next(new HttpError(403, "Parent accounts are read-only"));
  } catch (err) {
    next(err);
  }
};
