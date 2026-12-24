import { describe, it, expect } from "vitest";
import { defaultRacketId, repeatLast, setToRetire, tournamentsOn } from "../quickEntryModel";
import type { EquipmentItem, PlayerTournament, StringSetup } from "@/types";

const item = (o: Partial<EquipmentItem>) => ({ playerId: "p", category: "string", ...o }) as EquipmentItem;
const job = (o: Partial<StringSetup>) =>
  ({ id: "s", racketItemId: "r1", tensionMainsKg: 23, strungAt: "2026-03-01T00:00:00Z", ...o }) as StringSetup;

describe("quick entry prefills", () => {
  it("picks the racket of the last job, else the only racket, else none", () => {
    const rackets = [item({ id: "r1", category: "racket" }), item({ id: "r2", category: "racket" })];
    expect(defaultRacketId(rackets, [job({ racketItemId: "r1" }), job({ racketItemId: "r2", strungAt: "2026-04-01" })])).toBe("r2");
    expect(defaultRacketId(rackets.slice(0, 1), [])).toBe("r1");
    expect(defaultRacketId(rackets, [])).toBe("");
  });

  it("moves to a new set of the same name once the old one is used up", () => {
    const items = [
      item({ id: "old", name: "Gut", stringForm: "set", stringLengthM: 12, stringRemainingM: 0 }),
      item({ id: "new", name: "Gut", stringForm: "set", stringLengthM: 12 }),
    ];
    expect(repeatLast(job({ mainsItemId: "old", mainsCustomName: "Gut" }), items, [])?.data).toEqual({ mainsItemId: "new" });
  });

  it("carries both halves of a hybrid", () => {
    const out = repeatLast(job({ mainsCustomName: "Gut", crossesCustomName: "Poly" }), [], []);
    expect(out?.label).toBe("Gut / Poly");
    expect(out?.data).toEqual({ mainsCustomName: "Gut", crossesCustomName: "Poly" });
  });

  it("does not offer 'same' from a reel that cannot cover the job", () => {
    const items = [item({ id: "reel", name: "Poly", stringForm: "reel", stringLengthM: 200, stringRemainingM: 5 })];
    expect(repeatLast(job({ mainsItemId: "reel", mainsCustomName: "Poly", mainsLengthM: 12 }), items, [])).toBeNull();
  });

  it("does not retire a set strung after the date being recorded", () => {
    const setups = [job({ strungAt: "2026-03-10T00:00:00Z" })];
    expect(setToRetire(setups, "r1", "2026-03-01")).toBeNull();
    expect(setToRetire(setups, "r1", "2026-03-10")?.id).toBe("s");
  });

  it("finds tournaments played on a date, travel days included, withdrawn excluded", () => {
    const t = (status: string) =>
      ({ status, tournament: { startDate: "2026-03-10", endDate: "2026-03-12" } }) as PlayerTournament;
    expect(tournamentsOn([t("registered"), t("withdrawn")], "2026-03-09")).toHaveLength(1);
    expect(tournamentsOn([t("registered")], "2026-03-14")).toHaveLength(0);
  });
});
