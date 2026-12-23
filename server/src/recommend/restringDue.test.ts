import { describe, it, expect } from "vitest";
import { cadenceOf, currentSetOf, restringStatus } from "./restringDue";

const done = (hours: number | null, retiredReason: string, day = 1) => ({
  strungAt: `2026-05-0${day}T00:00:00.000Z`, retiredAt: "2026-06-01T00:00:00.000Z", retiredReason, hoursPlayed: hours,
});
const now = (hoursPlayed: number | null) => ({ strungAt: "2026-08-01T00:00:00.000Z", retiredAt: null, hoursPlayed });

describe("restring interval", () => {
  it("averages the sets that broke or died and leaves out the ones swapped early", () => {
    expect(cadenceOf([done(14, "broke"), done(22, "dead"), done(2, "switched")])).toEqual({ hours: 18, jobs: 2, onlyWornOut: true });
  });
  it("falls back to every finished set when fewer than two broke or died", () => {
    expect(cadenceOf([done(10, "broke"), done(20, "switched")])).toEqual({ hours: 15, jobs: 2, onlyWornOut: false });
  });
  it("has no interval from one finished set, or from sets without hours", () => {
    expect(cadenceOf([done(10, "broke")])).toBeNull();
    expect(cadenceOf([done(null, "broke"), done(0, "dead")])).toBeNull();
  });
});

describe("restring status", () => {
  const past = [done(14, "broke"), done(22, "dead")];
  it("is due at the interval, not before", () => {
    expect(restringStatus([...past, now(17.5)]).state).toBe("ok");
    expect(restringStatus([...past, now(18)])).toEqual({ state: "due", dueAtHours: 18, basedOnJobs: 2 });
  });
  it("is unknown — never due — without hours on the set or without an interval", () => {
    expect(restringStatus([...past, now(null)])).toEqual({ state: "unknown", dueAtHours: 18, basedOnJobs: 2 });
    expect(restringStatus([now(500)])).toEqual({ state: "unknown" });
  });
  it("reads the newest set that is still in the frame", () => {
    const older = { ...now(99), strungAt: "2026-07-01T00:00:00.000Z" };
    expect(currentSetOf([now(1), older])?.hoursPlayed).toBe(1);
    expect(currentSetOf(past)).toBeNull();
  });
});
