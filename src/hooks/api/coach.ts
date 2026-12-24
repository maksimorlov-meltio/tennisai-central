// What only a coach reads: the roster with "last logged", and one player's
// expenses. Everything else on the player file uses the shared hooks.
import { useQuery } from "@tanstack/react-query";
import { coachApi } from "@/api/endpoints/coach";
import { financeApi } from "@/api/endpoints/finance";
import type { CoachPlayer, PlayerExpenses } from "@/types";

export const coachQueryKeys = {
  players: ["coachPlayers"] as const,
  expenses: (playerId: string) => ["playerExpenses", playerId] as const,
};

export function useCoachPlayers() {
  return useQuery<CoachPlayer[]>({
    queryKey: coachQueryKeys.players,
    queryFn: async () => (await coachApi.getPlayers()).data,
  });
}

export function usePlayerExpenses(playerId: string) {
  return useQuery<PlayerExpenses>({
    queryKey: coachQueryKeys.expenses(playerId),
    queryFn: async () => (await financeApi.getExpenses(playerId)).data,
    enabled: !!playerId,
  });
}
