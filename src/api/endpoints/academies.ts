// Academies (server/src/academies). Live only when an API base is configured;
// offline, reads are honestly empty and writes refuse.
import type { ApiResponse, ConnectedPlayer } from "@/types";
import type { AcademyDetail, AcademyLoad, MyAcademies } from "@/types/academies";
import { apiClient } from "@/api/client";

const LIVE_API = Boolean(import.meta.env.VITE_API_BASE_URL);

const at = (academyId: string) => `/academies/${encodeURIComponent(academyId)}`;

async function write<T>(send: () => Promise<ApiResponse<T>>): Promise<ApiResponse<T>> {
  if (!LIVE_API) throw new Error("Academies need the live API (VITE_API_BASE_URL is not configured).");
  return send();
}

export const academiesApi = {
  async mine(): Promise<ApiResponse<MyAcademies>> {
    if (!LIVE_API) return { data: { canCreate: false, academies: [], invitations: [] } };
    return apiClient.get("/academies/mine");
  },
  async get(academyId: string): Promise<ApiResponse<AcademyDetail>> {
    if (!LIVE_API) throw new Error("Academies need the live API.");
    return apiClient.get(at(academyId));
  },
  async load(academyId: string): Promise<ApiResponse<AcademyLoad>> {
    if (!LIVE_API) throw new Error("Academies need the live API.");
    return apiClient.get(`${at(academyId)}/load`);
  },
  async assignedPlayers(): Promise<ApiResponse<ConnectedPlayer[]>> {
    if (!LIVE_API) return { data: [] };
    return apiClient.get("/academies/assigned-players");
  },
  create: (name: string) => write<{ id: string; name: string }>(() => apiClient.post("/academies", { name })),
  invite: (academyId: string, userId: string) =>
    write<null>(() => apiClient.post(`${at(academyId)}/invitations`, { userId })),
  accept: (academyId: string) => write<null>(() => apiClient.post(`${at(academyId)}/invitations/accept`)),
  decline: (academyId: string) => write<null>(() => apiClient.post(`${at(academyId)}/invitations/decline`)),
  setRole: (academyId: string, userId: string, role: "admin" | "coach") =>
    write<null>(() => apiClient.patch(`${at(academyId)}/members/${encodeURIComponent(userId)}`, { role })),
  removeMember: (academyId: string, userId: string) =>
    write<{ endedAssignments: number }>(() =>
      apiClient.delete(`${at(academyId)}/members/${encodeURIComponent(userId)}`),
    ),
  assign: (academyId: string, coachId: string, playerId: string) =>
    write<unknown>(() => apiClient.post(`${at(academyId)}/assignments`, { coachId, playerId })),
  unassign: (academyId: string, coachId: string, playerId: string) =>
    write<null>(() =>
      apiClient.delete(
        `${at(academyId)}/assignments/${encodeURIComponent(coachId)}/${encodeURIComponent(playerId)}`,
      ),
    ),
};
