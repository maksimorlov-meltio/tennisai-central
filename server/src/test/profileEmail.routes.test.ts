// Changing the email address when the verification link cannot reach it would
// lock the account out, so the change is refused or undone, and says so.
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const mail = vi.hoisted(() => ({ enabled: true }));

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));
vi.mock("../email/mailer", () => ({ sendVerificationEmail: vi.fn(async () => ({ sent: false })) }));
vi.mock("../env", async () => {
  const actual = await vi.importActual<typeof import("../env")>("../env");
  return {
    ...actual,
    env: { ...actual.env, requireEmailVerification: true },
    get emailEnabled() {
      return mail.enabled;
    },
  };
});

import { prisma } from "../db";
import { profileRouter } from "../profile/routes";
import { bearer, createTestApp, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/me", profileRouter]]);
const patch = () =>
  request(app).patch("/api/me/profile").set("Authorization", bearer("u-1")).send({ email: "new@example.com" });

beforeEach(() => {
  vi.clearAllMocks();
  mail.enabled = true;
  db.user.findUnique.mockResolvedValue({ email: "old@example.com", emailVerified: true });
  db.user.update.mockResolvedValue({ id: "u-1", email: "new@example.com", firstName: "A" });
});

describe("PATCH /api/me/profile with a new email", () => {
  it("is refused, unchanged, when there is no mail", async () => {
    mail.enabled = false;
    const res = await patch();
    expect(res.status).toBe(503);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("puts the old address back when the link cannot be sent", async () => {
    const res = await patch();
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/not changed/i);
    expect(db.user.update).toHaveBeenLastCalledWith({
      where: { id: "u-1" },
      data: { email: "old@example.com", emailVerified: true },
    });
  });

  it("401s without a token", async () => {
    const res = await request(app).patch("/api/me/profile").send({ email: "new@example.com" });
    expect(res.status).toBe(401);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
