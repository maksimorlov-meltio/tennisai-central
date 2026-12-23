// ============================================================
// Quick expense and quick string job — what gets prefilled, and the
// payload each sends to the EXISTING endpoints. Pure, like
// quickActionsModel.ts, so every prefill is reproducible from a fixture.
// ============================================================
import { addDays, format } from "date-fns";
import { canDraw, isActiveString, usualJobM } from "@/lib/equipment/bag";
import type {
  EquipmentItem,
  FinanceExpenseCategory,
  PlayerTournament,
  StringSetup,
  StringSetupCreateInput,
  StringSource,
} from "@/types";

// ─── Expense ────────────────────────────────────────────────────────────────

/** Chip order: what a junior on the road pays for comes first. */
export const EXPENSE_CHIPS: FinanceExpenseCategory[] = [
  "tournament_fee",
  "travel",
  "accommodation",
  "food",
  "stringing",
  "equipment",
  "coaching",
  "training",
  "tournament",
  "membership",
  "other",
];

export function parseAmount(input: string): number | null {
  const n = Number(input.trim().replace(",", "."));
  return input.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** The player's tournaments being played on `date`, with a travel day either side. */
export function tournamentsOn(entries: readonly PlayerTournament[], date: string): PlayerTournament[] {
  const shift = (iso: string, by: number) => format(addDays(new Date(`${iso.slice(0, 10)}T00:00:00`), by), "yyyy-MM-dd");
  return entries.filter(
    (e) =>
      (e.status === "registered" || e.status === "planned" || e.status === "played") &&
      date >= shift(e.tournament.startDate, -1) &&
      date <= shift(e.tournament.endDate, 1),
  );
}

// ─── String job ─────────────────────────────────────────────────────────────

const newestFirst = (a: StringSetup, b: StringSetup) => b.strungAt.localeCompare(a.strungAt);

/** The racket of the last job; failing that, the only racket there is. */
export function defaultRacketId(rackets: readonly EquipmentItem[], setups: readonly StringSetup[]): string {
  const last = [...setups].sort(newestFirst).find((s) => rackets.some((r) => r.id === s.racketItemId));
  return last?.racketItemId ?? (rackets.length === 1 ? rackets[0].id : "");
}

export function lastJobOn(setups: readonly StringSetup[], racketId: string): StringSetup | null {
  return setups.filter((s) => s.racketItemId === racketId).sort(newestFirst)[0] ?? null;
}

/** The set in the frame on `date`: it comes out when the new job is saved. */
export function setToRetire(setups: readonly StringSetup[], racketId: string, date: string): StringSetup | null {
  return (
    setups
      .filter((s) => s.racketItemId === racketId && !s.retiredAt && s.strungAt.slice(0, 10) <= date)
      .sort(newestFirst)[0] ?? null
  );
}

type Side = "mains" | "crosses";
type SideData = Partial<StringSetupCreateInput>;

function sideName(job: StringSetup, side: Side): string | undefined {
  const product = job[side];
  return job[`${side}CustomName`] ?? (product ? `${product.brand} ${product.model} ${product.variant}`.trim() : undefined);
}

function fromItem(item: EquipmentItem, side: Side, lengthM: number | undefined): SideData {
  return { [`${side}ItemId`]: item.id, ...(item.stringForm === "reel" ? { [`${side}LengthM`]: lengthM } : {}) };
}

/**
 * One side of "same as last time". The same bag item while it can still be
 * drawn from; a new set of the same name when the old set is used up; else the
 * name alone. `null` means a reel that cannot cover the job: that must not
 * quietly become a name with nothing deducted.
 */
function repeatSide(
  job: StringSetup,
  side: Side,
  items: readonly EquipmentItem[],
  setups: readonly StringSetup[],
): { data: SideData; name: string; item?: EquipmentItem; lengthM?: number } | null {
  const name = sideName(job, side);
  const itemId = job[`${side}ItemId`];
  const own = itemId ? items.find((i) => i.id === itemId) : undefined;
  const item =
    own && isActiveString(own)
      ? own
      : items.find((i) => i.stringForm === "set" && isActiveString(i) && i.name === name);
  if (item) {
    const lengthM = item.stringForm === "reel" ? (job[`${side}LengthM`] ?? usualJobM(item, setups)) : undefined;
    if (!canDraw(item, lengthM ?? 0)) return null;
    return { data: fromItem(item, side, lengthM), name: item.name, item, lengthM };
  }
  if (own?.stringForm === "reel") return null;
  if (!name) return null;
  const length = job[`${side}LengthM`];
  const source: StringSource | undefined = job[`${side}Source`];
  return {
    data: {
      [`${side}CustomName`]: name,
      ...(length !== undefined ? { [`${side}LengthM`]: length } : {}),
      ...(source ? { [`${side}Source`]: source } : {}),
    },
    name,
  };
}

export interface RepeatString {
  data: SideData;
  /** "RPM Blast" or, for a hybrid, "Gut / RPM Blast". */
  label: string;
  /** The bag items it draws from, so the other chips do not list them twice. */
  itemIds: string[];
}

export function repeatLast(
  job: StringSetup | null,
  items: readonly EquipmentItem[],
  setups: readonly StringSetup[],
): RepeatString | null {
  if (!job) return null;
  const mains = repeatSide(job, "mains", items, setups);
  if (!mains) return null;
  const hybrid = Boolean(job.crossesItemId || sideName(job, "crosses"));
  if (!hybrid) return { data: mains.data, label: mains.name, itemIds: mains.item ? [mains.item.id] : [] };
  const crosses = repeatSide(job, "crosses", items, setups);
  if (!crosses) return null;
  // Both halves off one reel must fit together.
  if (mains.item && mains.item.id === crosses.item?.id) {
    if (!canDraw(mains.item, (mains.lengthM ?? 0) + (crosses.lengthM ?? 0))) return null;
  }
  return {
    data: { ...mains.data, ...crosses.data },
    label: `${mains.name} / ${crosses.name}`,
    itemIds: [mains.item?.id, crosses.item?.id].filter((id): id is string => Boolean(id)),
  };
}

/** Strings in the bag a full bed can be strung from right now. */
export function pickableStrings(
  items: readonly EquipmentItem[],
  setups: readonly StringSetup[],
): Array<{ item: EquipmentItem; data: SideData }> {
  return items.filter(isActiveString).flatMap((item) => {
    const lengthM = item.stringForm === "reel" ? usualJobM(item, setups) : undefined;
    return canDraw(item, lengthM ?? 0) ? [{ item, data: fromItem(item, "mains", lengthM) }] : [];
  });
}
