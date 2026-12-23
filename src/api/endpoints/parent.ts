// ============================================================
// TennisAI — what a parent reads about a linked child.
//
// Which children, and what may be shown, is decided by the server
// (server/src/parent). Without a live API this returns nothing rather than
// inventing a child.
// ============================================================

import { apiClient } from "@/api/client";
import type { ApiResponse, LinkedChild, ParentTraining } from "@/types";

const LIVE_API = Boolean(import.meta.env.VITE_API_BASE_URL);

export const parentApi = {
  async getChildren(): Promise<ApiResponse<LinkedChild[]>> {
    if (!LIVE_API) return { data: [] };
    return apiClient.get("/parent/children");
  },
  async getChildTrainings(childId: string): Promise<ApiResponse<ParentTraining[]>> {
    if (!LIVE_API) return { data: [] };
    return apiClient.get(`/parent/children/${encodeURIComponent(childId)}/trainings`);
  },
};
