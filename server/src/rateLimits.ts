// ============================================================================
// Who is throttled, and how hard. Mounted by index.ts before the routers, and
// by the specs on its own app, so the table below is what actually runs.
//
// All windows are 15 minutes. "per IP" means everyone behind one network (a
// club's Wi-Fi) shares the allowance, which is why only the endpoints that take
// a credential or send mail are counted that tightly. An IPv6 address counts as
// its /64, which is what one customer is given.
//
//   POST /api/auth/login                      30 FAILED attempts per IP
//   POST /api/auth/signup                     30 per IP
//   POST /api/auth/forgot-password  }         10 per IP, shared
//   POST /api/auth/resend-verification }
//   POST /api/auth/reset-password   }         30 per IP, shared
//   POST /api/auth/verify-email     }
//   POST /api/auth/guardian-consent }
//   PATCH /api/me/profile                     20 per user, and 60 per IP across
//                                             users (a new email sends mail)
//   GET  /api/auth/me                         600 per user, outside the general cap
//   everything else under /api                300 per user, or per IP if signed out
// ============================================================================

import type { Express, Request } from "express";
import rateLimit, { type Options } from "express-rate-limit";
import { bearerFrom, verifyToken } from "./auth/jwt";

const WINDOW_MS = 15 * 60 * 1000;

export const LIMITS = {
  loginFailures: 30,
  signup: 30,
  mail: 10,
  linkToken: 30,
  profile: 20,
  profileNetwork: 60,
  session: 600,
  api: 300,
} as const;

const TOO_MANY_ATTEMPTS = "Too many attempts. Please try again later.";
const TOO_MANY_REQUESTS = "Too many requests. Please slow down and try again shortly.";

/** One IPv6 customer holds a whole /64, so counting single addresses counts nothing. */
export function networkOf(ip = "unknown"): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return mapped;
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * A signed-in person is counted as themselves, so team-mates on one network do
 * not spend each other's allowance. Only a token this server signed counts:
 * anything else is counted by address, so inventing tokens buys nothing.
 */
function userOrIp(req: Request): string {
  const userId = verifyToken(bearerFrom(req.headers.authorization));
  return userId ? `user:${userId}` : `ip:${networkOf(req.ip)}`;
}

/** A fresh set of counters each call. */
export function mountRateLimits(app: Express): void {
  // A mounted router swallows a doubled slash: /api/auth//login reaches the
  // sign-in handler but not a limiter on /api/auth/login. No client sends one.
  app.use((req, res, next) =>
    req.path.includes("//") ? void res.status(404).json({ message: "Not found" }) : next(),
  );

  const limiter = (max: number, message: string, extra: Partial<Options> = {}) =>
    rateLimit({
      windowMs: WINDOW_MS,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message },
      keyGenerator: (req) => networkOf(req.ip),
      ...extra,
    });

  app.use(
    "/api",
    limiter(LIMITS.api, TOO_MANY_REQUESTS, {
      keyGenerator: userOrIp,
      // Session restore has its own, larger allowance below. `app.get` also
      // serves HEAD, so both are named here.
      skip: (req) => (req.method === "GET" || req.method === "HEAD") && /^\/auth\/me\/?$/i.test(req.path),
    }),
  );

  app.get("/api/auth/me", limiter(LIMITS.session, TOO_MANY_REQUESTS, { keyGenerator: userOrIp }));

  // `app.post` matches paths exactly as the router does (case, trailing slash).
  app.post("/api/auth/login", limiter(LIMITS.loginFailures, TOO_MANY_ATTEMPTS, { skipSuccessfulRequests: true }));
  app.post("/api/auth/signup", limiter(LIMITS.signup, TOO_MANY_ATTEMPTS));
  const mail = limiter(LIMITS.mail, TOO_MANY_ATTEMPTS);
  app.post("/api/auth/forgot-password", mail);
  app.post("/api/auth/resend-verification", mail);
  const linkToken = limiter(LIMITS.linkToken, TOO_MANY_ATTEMPTS);
  app.post("/api/auth/reset-password", linkToken);
  app.post("/api/auth/verify-email", linkToken);
  app.post("/api/auth/guardian-consent", linkToken);
  app.patch("/api/me/profile", limiter(LIMITS.profileNetwork, TOO_MANY_REQUESTS));
  app.patch("/api/me/profile", limiter(LIMITS.profile, TOO_MANY_REQUESTS, { keyGenerator: userOrIp }));
}
