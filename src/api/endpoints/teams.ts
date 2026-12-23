// Teams are migrated to the real backend (server/src/teams). Live whenever an
// absolute API base is configured; otherwise the in-memory mock is used for
// offline frontend work and tests.
import type { Team, TeamOverview, ConnectedPlayer, ApiResponse } from "@/types";
import { apiClient } from "@/api/client";
import { mockStore } from "@/mock/store";

const USE_MOCK = !import.meta.env.VITE_API_BASE_URL;
const delay = (ms = 300) => new Promise((r) => setTimeout(r, ms));

export const teamsApi = {
  async getTeams(): Promise<ApiResponse<Team[]>> {
    if (USE_MOCK) { await delay(); return { data: mockStore.getTeams() }; }
    return apiClient.get("/teams");
  },

  async getTeam(id: string): Promise<ApiResponse<Team>> {
    if (USE_MOCK) {
      await delay();
      const t = mockStore.getTeam(id);
      if (!t) throw { status: 404, message: "Team not found" };
      return { data: t };
    }
    return apiClient.get(`/teams/${id}`);
  },

  async createTeam(data: { name: string; coachId: string; description?: string }): Promise<ApiResponse<Team>> {
    if (USE_MOCK) { await delay(); return { data: mockStore.createTeam(data), message: "Team created" }; }
    return apiClient.post("/teams", data);
  },

  async updateTeam(id: string, data: Partial<Team>): Promise<ApiResponse<Team>> {
    if (USE_MOCK) { await delay(); return { data: mockStore.updateTeam(id, data), message: "Team updated" }; }
    return apiClient.patch(`/teams/${id}`, data);
  },

  async deleteTeam(id: string): Promise<ApiResponse<null>> {
    if (USE_MOCK) { await delay(); mockStore.deleteTeam(id); return { data: null, message: "Team deleted" }; }
    return apiClient.delete(`/teams/${id}`);
  },

  /** Adds all of them or none of them. */
  async addTeamMembers(teamId: string, players: ConnectedPlayer[]): Promise<ApiResponse<Team>> {
    if (USE_MOCK) {
      await delay();
      for (const player of players) mockStore.addTeamMember(teamId, player);
      return { data: mockStore.getTeam(teamId)!, message: "Players added" };
    }
    return apiClient.post(`/teams/${teamId}/members`, { playerUserIds: players.map((p) => p.id) });
  },

  /** The group in numbers. Counted from records, so there is nothing to show offline. */
  async getOverview(teamId: string): Promise<ApiResponse<TeamOverview>> {
    if (USE_MOCK) throw { status: 503, message: "Team numbers need the live API" };
    return apiClient.get(`/teams/${teamId}/overview`);
  },

  async removeTeamMember(teamId: string, playerId: string): Promise<ApiResponse<Team>> {
    if (USE_MOCK) { await delay(); return { data: mockStore.removeTeamMember(teamId, playerId), message: "Player removed" }; }
    return apiClient.delete(`/teams/${teamId}/members/${playerId}`);
  },
};
