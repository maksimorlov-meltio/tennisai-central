// A verification link proves one address. A parent account's VERIFIED address is
// what makes it a young child's guardian (parent/access.ts), so a link received
// at one mailbox must not verify another.
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));
vi.mock("../email/mailer", () => ({
  sendWelcomeEmail: vi.fn(async () => ({ sent: true })),
  sendVerificationEmail: vi.fn(async () => ({ sent: true })),
  sendPasswordResetEmail: vi.fn(async () => ({ sent: true })),
  sendNotificationEmail: vi.fn(async () => ({ sent: true })),
}));
vi.mock("../env", async () => {
  const actual = await vi.importActual<typeof import("../env")>("../env");
  return { ...actual, env: { ...actual.env, requireEmailVerification: true }, emailEnabled: true };
});

import { prisma } from "../db";
import { authRouter } from "../auth/routes";
import { signPurposeToken } from "../auth/jwt";
import { profileRouter } from "../profile/routes";
import { sendVerificationEmail } from "../email/mailer";
import { asMock, bearer, createTestApp, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/auth", authRouter], ["/api/me", profileRouter]]);

let row: Record<string, unknown>;
const lastLink = () => {
  const url = asMock(sendVerificationEmail).mock.lastCall![2] as string;
  return new URL(url).searchParams.get("token")!;
};
const verify = (token: string) => request(app).post("/api/auth/verify-email").send({ token });
const changeTo = (email: string) =>
  request(app).patch("/api/me/profile").set("Authorization", bearer("mallory")).send({ email });

beforeEach(() => {
  vi.clearAllMocks();
  row = { id: "mallory", email: "mallory@example.com", emailVerified: false, firstName: "Mallory", role: "observer" };
  db.user.findUnique.mockImplementation(async () => ({ ...row }));
  db.user.update.mockImplementation(async ({ data }) => {
    for (const [k, v] of Object.entries(data)) if (v !== undefined) row[k] = v;
    return { ...row };
  });
  db.user.updateMany.mockImplementation(async ({ where, data }) => {
    if (where.email !== row.email) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  });
});

describe("POST /api/auth/verify-email", () => {
  it("refuses a link sent to the old address once the account claims a guardian's", async () => {
    await request(app).post("/api/auth/resend-verification").send({ email: "mallory@example.com" });
    const own = lastLink();
    expect((await changeTo("mum@example.com")).status).toBe(200);

    expect((await verify(own)).status).toBe(400);
    expect(row).toMatchObject({ email: "mum@example.com", emailVerified: false });
  });

  it("accepts the link sent to the new address", async () => {
    await changeTo("new@example.com");
    expect((await verify(lastLink())).status).toBe(200);
    expect(row.emailVerified).toBe(true);
  });

  it("refuses a link from before links named an address, and puts no address in the URL", async () => {
    expect((await verify(signPurposeToken("mallory", "verify_email", "1d"))).status).toBe(400);
    await changeTo("new@example.com");
    expect(Buffer.from(lastLink().split(".")[1], "base64url").toString()).not.toContain("new@example.com");
  });
});
