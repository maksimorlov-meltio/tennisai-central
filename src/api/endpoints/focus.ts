// "What to work on" and the coach briefing (server/src/focus). Live API only:
// without it reads are honestly empty and nothing is ever written up.
import type { ApiResponse } from "@/types";
import type { Briefing, BriefingWriteup, FocusResult } from "@/types/focus";
import { apiClient } from "@/api/client";

const LIVE_API = Boolean(import.meta.env.VITE_API_BASE_URL);

const nothing = (): FocusResult => ({
  version: "focus/1",
  status: "too_little_data",
  items: [],
  missing: [],
  totals: { matches: 0, wins: 0, losses: 0, sessions: 0, checkIns: 0, daysToTournament: null },
});

const base = (playerId: string) => `/players/${encodeURIComponent(playerId)}`;

export const focusApi = {
  async focus(playerId: string): Promise<FocusResult> {
    if (!LIVE_API) return nothing();
    return (await apiClient.get<ApiResponse<FocusResult>>(`${base(playerId)}/focus`)).data;
  },
  async briefing(playerId: string): Promise<Briefing> {
    if (!LIVE_API) return { focus: nothing(), changes: null, writeup: null };
    return (await apiClient.get<ApiResponse<Briefing>>(`${base(playerId)}/briefing`)).data;
  },
  async writeBriefing(playerId: string, language: string): Promise<BriefingWriteup> {
    return (await apiClient.post<ApiResponse<BriefingWriteup>>(`${base(playerId)}/briefing/writeup`, { language })).data;
  },
};
