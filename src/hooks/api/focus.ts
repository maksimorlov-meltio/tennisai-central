import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { focusApi } from "@/api/endpoints/focus";

export const focusQueryKeys = {
  focus: (playerId: string) => ["focus", playerId] as const,
  briefing: (playerId: string) => ["briefing", playerId] as const,
};

export function useFocus(playerId: string) {
  return useQuery({ queryKey: focusQueryKeys.focus(playerId), queryFn: () => focusApi.focus(playerId), enabled: !!playerId });
}

export function useBriefing(playerId: string) {
  return useQuery({ queryKey: focusQueryKeys.briefing(playerId), queryFn: () => focusApi.briefing(playerId), enabled: !!playerId });
}

/** The text lives in this component's memory only; leaving the page drops it. */
export function useWriteBriefing(playerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (language: string) => focusApi.writeBriefing(playerId, language),
    // Counters and the cool-down move on success and on refusal alike.
    onSettled: () => client.invalidateQueries({ queryKey: focusQueryKeys.briefing(playerId) }),
  });
}
