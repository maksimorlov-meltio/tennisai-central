// The coach's own roster, with when each player last logged something
// themselves (server/src/coach). In mock mode there are no authored records to
// derive that from, so the roster is empty and the UI makes no claim.
import type { ApiResponse, CoachPlayer } from "@/types";
import { apiClient } from "@/api/client";

const USE_MOCK = !import.meta.env.VITE_API_BASE_URL;

export const coachApi = {
  async getPlayers(): Promise<ApiResponse<CoachPlayer[]>> {
    if (USE_MOCK) return { data: [] };
    return apiClient.get("/coach/players");
  },
};
