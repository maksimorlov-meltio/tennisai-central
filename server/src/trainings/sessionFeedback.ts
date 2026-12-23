// ============================================================================
// The ONLY place that reads or writes `Training.playerSessionFeedback`. Pure.
//
// One JSON column, one check-in per player inside it:
//
//   { "byPlayer": { "<playerId>": Entry, ... }, "unsigned"?: Entry }
//
// Rows written before this hold a bare Entry. It belongs to the player in its
// `submittedBy`. An unsigned one belongs to the sole participant if there is
// exactly one, and otherwise to nobody: no player is ever shown it, and it is
// never counted as anyone's word. Old rows are read as they are; a row takes the
// new shape only when somebody next checks in on it, keeping what it held.
//
// Nothing outside this file should index into the raw column.
// ============================================================================

export interface CheckIn {
  feeling?: string;
  energyLevel?: number;
  tags: string[];
  note?: string;
  submittedAt?: string;
  /** Whose it is. Absent only on an unsigned legacy row from a group session. */
  submittedBy?: string;
}

type Json = Record<string, unknown>;

interface Parsed {
  byPlayer: Map<string, Json>;
  unsigned?: Json;
}

function isObject(v: unknown): v is Json {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function parse(raw: unknown, participantIds: readonly string[]): Parsed {
  const byPlayer = new Map<string, Json>();
  if (!isObject(raw)) return { byPlayer };

  let loose: unknown = raw;
  if (isObject(raw.byPlayer)) {
    for (const [id, entry] of Object.entries(raw.byPlayer)) {
      if (id && isObject(entry)) byPlayer.set(id, entry);
    }
    loose = raw.unsigned;
  }
  if (!isObject(loose) || Object.keys(loose).length === 0) return { byPlayer };

  const signer = typeof loose.submittedBy === "string" ? loose.submittedBy : "";
  const owner = signer || (participantIds.length === 1 ? participantIds[0] : "");
  if (!owner) return { byPlayer, unsigned: loose };
  if (!byPlayer.has(owner)) byPlayer.set(owner, loose);
  return { byPlayer };
}

/** A stored entry as a check-in, or null when there is nothing readable in it. */
function toCheckIn(entry: Json, playerId: string | undefined): CheckIn | null {
  const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const feeling = text(entry.feeling);
  const energyLevel =
    typeof entry.energyLevel === "number" && Number.isFinite(entry.energyLevel) ? entry.energyLevel : undefined;
  const tags = Array.isArray(entry.tags) ? entry.tags.filter((t): t is string => typeof t === "string") : [];
  if (feeling === undefined && energyLevel === undefined && tags.length === 0) return null;
  return {
    feeling,
    energyLevel,
    tags,
    note: text(entry.note),
    submittedAt: text(entry.submittedAt),
    submittedBy: playerId,
  };
}

/** This player's own check-in, or null. */
export function checkInOf(raw: unknown, participantIds: readonly string[], playerId: string): CheckIn | null {
  const entry = parse(raw, participantIds).byPlayer.get(playerId);
  return entry ? toCheckIn(entry, playerId) : null;
}

/** Every signed check-in in the column, including from players since taken off. */
export function signedCheckIns(raw: unknown, participantIds: readonly string[]): CheckIn[] {
  return [...parse(raw, participantIds).byPlayer]
    .map(([id, entry]) => toCheckIn(entry, id))
    .filter((c): c is CheckIn => c !== null);
}

/**
 * What one reader may be sent.
 *
 * `seesAll` (the session's coaches): every current participant's, plus the
 * unsigned legacy one if there is one. Anyone else: their own and nothing
 * else, so the answer is the same whether or not a team-mate has checked in.
 */
export function checkInsFor(
  raw: unknown,
  participantIds: readonly string[],
  viewer: { id: string | undefined; seesAll: boolean },
): CheckIn[] {
  if (!viewer.seesAll) {
    if (!viewer.id || !participantIds.includes(viewer.id)) return [];
    const own = checkInOf(raw, participantIds, viewer.id);
    return own ? [own] : [];
  }
  const { byPlayer, unsigned } = parse(raw, participantIds);
  const all = participantIds.map((id) => {
    const entry = byPlayer.get(id);
    return entry ? toCheckIn(entry, id) : null;
  });
  if (unsigned) all.push(toCheckIn(unsigned, undefined));
  return all.filter((c): c is CheckIn => c !== null);
}

/** The column's next value: this player's entry replaced, everyone else's kept. */
export function withCheckIn(
  raw: unknown,
  participantIds: readonly string[],
  playerId: string,
  entry: Json,
): { byPlayer: Record<string, Json>; unsigned?: Json } {
  const { byPlayer, unsigned } = parse(raw, participantIds);
  byPlayer.set(playerId, entry);
  return { byPlayer: Object.fromEntries(byPlayer), ...(unsigned ? { unsigned } : {}) };
}
