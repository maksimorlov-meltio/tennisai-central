import { describe, expect, it } from "vitest";
import { defaultTrainingView, needsReview } from "@/lib/training/trainingView";
import type { TrainingSession } from "@/types";

const now = new Date("2026-12-24T12:00:00Z");
const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString();
const session = (offset: number, extra: Partial<TrainingSession> = {}): TrainingSession => ({
  id: String(offset), title: "S", trainingType: "individual", coachId: "c", playerIds: ["p"],
  startDate: day(offset), endDate: day(offset), createdAt: day(offset), ...extra,
});
const review = { rating: 3, workedOn: "serve", nextSteps: "", reviewedAt: day(0) };
const checkIn = [{ feeling: "good" as const, energyLevel: 3, tags: [], submittedBy: "p" }];

describe("what Trainings opens on", () => {
  const view = (rows: TrainingSession[], role: "coach" | "player") =>
    defaultTrainingView(rows, role, role === "coach" ? "c" : "p", now);

  it("coach: Past while anything waits for a review, even with sessions coming", () => {
    expect(view([session(-30), session(2)], "coach")).toBe("past");
  });
  it("coach: Upcoming once all are reviewed; a cancelled session needs none", () => {
    expect(view([session(-3, { review }), session(-2, { status: "cancelled" }), session(2)], "coach")).toBe("upcoming");
    expect(needsReview(session(-2, { status: "cancelled" }), now)).toBe(false);
  });
  it("player: Past while the latest session, a few days old, has no check-in", () => {
    expect(view([session(-1), session(2)], "player")).toBe("past");
  });
  it("player: an ignored session stops pulling them back after a few days", () => {
    expect(view([session(-10), session(2)], "player")).toBe("upcoming");
    expect(view([session(-1, { sessionCheckIns: checkIn }), session(2)], "player")).toBe("upcoming");
  });
  it("never an empty Upcoming while there are past sessions", () => {
    expect(view([session(-10)], "player")).toBe("past");
    expect(view([session(-10, { review })], "coach")).toBe("past");
    expect(view([], "coach")).toBe("upcoming");
  });
});
