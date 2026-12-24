// ============================================================================
// HTTP route tests — a minor signs up on a server that cannot send email.
//
// With no transport there is no way to get the consent link to a parent. It
// must not be handed out any other way (a response or a log would let anyone
// approve any child), and an account must not be created that can then never be
// opened. So signup is refused, and says why.
//
// ENV IS PINNED (this pairing has broken CI here before): the mail-off state is
// reached with REQUIRE_EMAIL_VERIFICATION off here, so that the refusal under
// test is the minor's own and not the general one. Locally
// server/.env sets that flag; CI has no .env and gets the secure default. Both
// are fixed here so the spec means the same thing in both places.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("../test/harness")).createPrismaMock() }));

vi.mock("../env", async () => {
  const actual = await vi.importActual<typeof import("../env")>("../env");
  return {
    ...actual,
    env: { ...actual.env, requireEmailVerification: false, appUrl: "https://tennis.example" },
    emailEnabled: false,
    mailTransport: null,
  };
});

vi.mock("../email/mailer", () => ({
  sendWelcomeEmail: vi.fn(async () => ({ sent: false })),
  sendVerificationEmail: vi.fn(async () => ({ sent: false })),
  sendPasswordResetEmail: vi.fn(async () => ({ sent: false })),
  sendNotificationEmail: vi.fn(async () => ({ sent: false })),
}));

import { prisma } from "../db";
import { authRouter } from "./routes";
import { sendNotificationEmail } from "../email/mailer";
import { createTestApp, prismaMockFrom } from "../test/harness";
import { ageFromIsoDate, todayUtc } from "./age";
import { GUARDIAN_CONSENT_PENDING_STATUS, minorAgeThreshold } from "./guardianConsent";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/auth", authRouter]]);

/**
 * A date of birth one year under the age of digital consent today (UTC) — the
 * applicant this file is about.
 *
 * Read from `minorAgeThreshold()` rather than written as a number: this spec
 * does not pin MINOR_AGE_THRESHOLD, so the threshold in force is whatever the
 * deployment (or the run) says, and "a 14-year-old" would stop meaning "a
 * minor" the moment that changed. The age is checked against the real maths
 * before use, so a month or leap-year edge cannot silently mis-age it.
 */
function dobBelowThreshold(): string {
  const years = minorAgeThreshold() - 1;
  const now = new Date();
  const iso = new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()))
    .toISOString()
    .slice(0, 10);
  expect(ageFromIsoDate(iso, todayUtc()), `fixture ${iso}`).toBe(years);
  return iso;
}

const minorSignup = () => ({
  email: "junior@example.com",
  password: "correct-horse-battery",
  firstName: "Juana",
  lastName: "Ramirez",
  role: "player",
  termsAccepted: true,
  dateOfBirth: dobBelowThreshold(),
  guardianName: "Marta Ramirez",
  guardianEmail: "marta@example.com",
});

beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue(null);
});

describe("a minor signs up with no mail transport configured", () => {
  it("is refused and nothing is written", async () => {
    const res = await request(app).post("/api/auth/signup").send(minorSignup());

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("guardian_mail_unavailable");
    expect(res.body.message).toMatch(/nothing has been saved/i);
    expect(res.body.message).toMatch(/ask your coach/i);
    expect(res.body.message).not.toMatch(/we've emailed/i);
    expect(db.user.create).not.toHaveBeenCalled();
    expect(sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("says that rather than asking for guardian details it could not use", async () => {
    const { guardianName: _n, guardianEmail: _e, ...bare } = minorSignup();

    const res = await request(app).post("/api/auth/signup").send(bare);

    expect(res.body.code).toBe("guardian_mail_unavailable");
  });

  it("publishes that it has no mail, so the form can say so first", async () => {
    const res = await request(app).get("/api/auth/signup-policy");

    expect(res.body.data).toMatchObject({ emailAvailable: false, signupOpen: true });
  });

  it("tells an account already stuck that no email was sent", async () => {
    db.user.findUnique.mockResolvedValue({
      id: "u-1",
      email: "junior@example.com",
      // A real bcrypt digest, so the refusal is the gate and not a bad password.
      passwordHash: (await import("bcryptjs")).default.hashSync("correct-horse-battery", 4),
      role: "player",
      firstName: "Juana",
      lastName: "Ramirez",
      emailVerified: true,
      guardianConsentRequired: true,
      guardianConsentAt: null,
      guardianConsentToken: null,
      guardianConsentSentAt: null,
      guardianEmail: "marta@example.com",
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "junior@example.com", password: "correct-horse-battery" });

    expect(res.status).toBe(GUARDIAN_CONSENT_PENDING_STATUS);
    expect(res.body.code).toBe("guardian_consent_not_sent");
    expect(res.body.message).toMatch(/no approval email has been sent/i);
    expect(res.body.message).not.toMatch(/we've emailed/i);
    expect(JSON.stringify(res.body)).not.toContain("accessToken");
    expect(db.user.update).not.toHaveBeenCalled();
    expect(sendNotificationEmail).not.toHaveBeenCalled();
  });
});
