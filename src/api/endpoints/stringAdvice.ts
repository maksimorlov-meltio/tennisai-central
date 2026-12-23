// ============================================================
// String advice for one player at one tournament
// (server/src/recommend — the deterministic strings engine).
//
// No mock: the answer is computed from the player's own string log and the
// event's real conditions, or it is not shown.
// ============================================================
import type { ApiResponse } from "@/types";
import { apiClient } from "@/api/client";

export interface AdviceReason {
  /** Stable machine key; the screen localises by it. */
  code: string;
  params: Record<string, string | number | boolean>;
  /** The server's own English sentence — the fallback for a code this build does not know. */
  textEn: string;
}

export interface VenueAdvice {
  tournament: string;
  headline: "change" | "keep" | "start";
  /** Kilograms, always. */
  eventKg: number;
  insteadOfKg: number;
  comparedWith: "last_job" | "starting_point";
  /** What the event alone moved; the rest is ordinary advice for the racket. */
  deltaKg: number;
  basis: "forecast" | "typical" | "observed" | "indoor" | null;
  basedOnYears?: number;
  confidence: "low" | "medium";
  reasons: AdviceReason[];
}

export interface StringAdvice {
  racketItemId: string;
  racketName: string;
  venue?: VenueAdvice;
  reasons: AdviceReason[];
  cautions: Array<{ code: string; textEn: string }>;
}

export const stringAdviceApi = {
  async forTournament(playerId: string, tournamentId: string): Promise<StringAdvice> {
    const res = await apiClient.get<ApiResponse<StringAdvice>>(
      `/players/${playerId}/recommendations/strings?tournamentId=${encodeURIComponent(tournamentId)}`,
    );
    return res.data;
  },
};
