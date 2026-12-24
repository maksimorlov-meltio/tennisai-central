// ============================================================================
// The limiters index.ts mounts, on the real auth and profile routers: what is
// still throttled, and what must no longer be.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import bcrypt from "bcryptjs";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));
vi.mock("../email/mailer", () => ({
  sendWelcomeEmail: vi.fn(async () => ({ sent: true })),
  sendVerificationEmail: vi.fn(async () => ({ sent: true })),
  sendPasswordResetEmail: vi.fn(async () => ({ sent: true })),
  sendNotificationEmail: vi.fn(async () => ({ sent: true })),
}));
vi.mock("../env", async () => {
  const actual = await vi.importActual<typeof import("../env")>("../env");
  return {
    ...actual,
    env: { ...actual.env, requireEmailVerification: false },
    emailEnabled: true,
    mailTransport: "smtp" as const,
  };
});

import { prisma } from "../db";
import { authRouter } from "../auth/routes";
import { errorHandler } from "../http";
import { LIMITS, mountRateLimits, networkOf } from "../rateLimits";
import { bearer, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const PASSWORD = "correct-horse-battery";
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

const userRow = (id: string) => ({
  id,
  email: `${id}@example.com`,
  passwordHash,
  role: "player",
  firstName: "Test",
  lastName: "Player",
  emailVerified: true,
  guardianConsentRequired: false,
  guardianConsentAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

/** Fresh counters each time, composed the way index.ts composes them. */
function build() {
  const app = express();
  app.set("trust proxy", 1); // as index.ts, behind Caddy
  app.use(express.json());
  mountRateLimits(app);
  app.use("/api/auth", authRouter);
  app.get("/api/things", (_req, res) => res.json({ data: [] }));
  app.use(errorHandler);
  return app;
}

async function times(n: number, send: () => request.Test) {
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) statuses.push((await send()).status);
  return statuses;
}

beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockImplementation((args: { where: { id?: string; email?: string } }) =>
    Promise.resolve(userRow(args.where.id ?? args.where.email?.split("@")[0] ?? "u-1")),
  );
});

describe("session restore is not held to the brute-force limit", () => {
  it("keeps the 31st page load in 15 minutes signed in", async () => {
    const app = build();
    const statuses = await times(31, () => request(app).get("/api/auth/me").set("Authorization", bearer("u-1")));
    expect(statuses[30]).toBe(200);
    expect(new Set(statuses)).toEqual(new Set([200]));
  });

  it("still answers after the network has used the whole general allowance", async () => {
    const app = build();
    await times(LIMITS.api, () => request(app).get("/api/things"));
    expect((await request(app).get("/api/things")).status).toBe(429);
    expect((await request(app).get("/api/auth/me").set("Authorization", bearer("u-1"))).status).toBe(200);
    // Somebody signed in on the same network is counted as themselves.
    expect((await request(app).get("/api/things").set("Authorization", bearer("u-2"))).status).toBe(200);
  });

  it("has a ceiling of its own, per person", async () => {
    const app = build();
    const me = (id: string) => request(app).get("/api/auth/me").set("Authorization", bearer(id));
    await times(LIMITS.session, () => me("u-1"));
    expect((await me("u-1")).status).toBe(429);
    expect((await me("u-2")).status).toBe(200);
  }, 30_000);

  it("counts a forged token by address, not as a new person", async () => {
    const app = build();
    let i = 0;
    await times(LIMITS.api, () => request(app).get("/api/things").set("Authorization", `Bearer forged-${i++}`));
    expect((await request(app).get("/api/things").set("Authorization", "Bearer forged-x")).status).toBe(429);
  });
});

describe("credential and mail endpoints are still throttled", () => {
  const login = (app: express.Express, password: string, path = "/api/auth/login") =>
    request(app).post(path).send({ email: "u-1@example.com", password });

  it(`refuses login after ${LIMITS.loginFailures} failures, however the path is spelled`, async () => {
    const app = build();
    const failed = await times(LIMITS.loginFailures, () => login(app, "wrong"));
    expect(new Set(failed)).toEqual(new Set([401]));
    for (const path of ["/api/auth/login", "/api/auth/LOGIN", "/api/auth/login/"]) {
      expect((await login(app, "wrong", path)).status).toBe(429);
    }
    // Not even the right password gets a guess through once the limit is hit.
    expect((await login(app, PASSWORD)).status).toBe(429);
    // A signed-in token does not buy a fresh login allowance.
    expect((await login(app, "wrong").set("Authorization", bearer("u-9"))).status).toBe(429);
  });

  it.each(["/api/auth//login", "/api//auth/login", "//api/auth/login", "/api/auth///login"])(
    "gives %s no guesses at all, let alone unlimited ones",
    async (path) => {
      const app = build();
      expect((await login(app, "wrong", path)).status).toBe(404);
      expect((await login(app, PASSWORD, path)).status).toBe(404);
      expect(db.user.findUnique).not.toHaveBeenCalled();
    },
  );

  it("is not reset by signing in to an account of one's own in between", async () => {
    const app = build();
    for (let i = 0; i < LIMITS.loginFailures; i++) {
      expect((await login(app, "wrong")).status).toBe(401);
      if (i % 5 === 0) expect((await login(app, PASSWORD)).status).toBe(200);
    }
    expect((await login(app, "wrong")).status).toBe(429);
  });

  it("counts the address the proxy saw, not one the client writes in X-Forwarded-For", async () => {
    const app = build();
    let i = 0;
    const spoofed = () => login(app, "wrong").set("X-Forwarded-For", `198.51.100.${i++}, 203.0.113.7`);
    await times(LIMITS.loginFailures, spoofed);
    expect((await spoofed()).status).toBe(429);
  });

  it("counts one IPv6 network as one address", async () => {
    const app = build();
    let i = 1;
    const from = (net: string) => login(app, "wrong").set("X-Forwarded-For", `${net}::${(i++).toString(16)}`);
    await times(LIMITS.loginFailures, () => from("2001:db8:1:2"));
    expect((await from("2001:db8:1:2")).status).toBe(429);
    expect((await from("2001:db8:1:3")).status).toBe(401);
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });

  it("does not count successful sign-ins against a shared network", async () => {
    const app = build();
    const ok = await times(LIMITS.loginFailures + 5, () => login(app, PASSWORD));
    expect(new Set(ok)).toEqual(new Set([200]));
  });

  it.each([
    ["/api/auth/signup", LIMITS.signup],
    ["/api/auth/forgot-password", LIMITS.mail],
    ["/api/auth/resend-verification", LIMITS.mail],
    ["/api/auth/reset-password", LIMITS.linkToken],
    ["/api/auth/verify-email", LIMITS.linkToken],
    ["/api/auth/guardian-consent", LIMITS.linkToken],
  ])("refuses %s after %i requests", async (path, max) => {
    const app = build();
    const before = await times(max, () => request(app).post(path).send({}));
    expect(before).not.toContain(429);
    expect((await request(app).post(path).send({})).status).toBe(429);
  });

  it("shares one allowance between the two endpoints that send a link on request", async () => {
    const app = build();
    await times(LIMITS.mail, () => request(app).post("/api/auth/forgot-password").send({}));
    expect((await request(app).post("/api/auth/resend-verification").send({})).status).toBe(429);
  });

  it("limits profile changes, which can send mail, per person", async () => {
    const app = build();
    const patch = () => request(app).patch("/api/me/profile").set("Authorization", bearer("u-1")).send({});
    await times(LIMITS.profile, patch);
    expect((await patch()).status).toBe(429);
  });

  it("does not let a stack of accounts multiply the mail one address can send", async () => {
    const app = build();
    let i = 0;
    const patch = () => request(app).patch("/api/me/profile").set("Authorization", bearer(`sock-${i++}`)).send({});
    expect(await times(LIMITS.profileNetwork, patch)).not.toContain(429);
    expect((await patch()).status).toBe(429);
  });
});
