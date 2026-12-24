import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { academiesApi } from "@/api/endpoints/academies";
import { toast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";
import { useConnections } from "@/store/ConnectionStore";

const academiesKey = ["academies"] as const;

export function useMyAcademies(userId: string | undefined) {
  return useQuery({
    queryKey: [...academiesKey, "mine", userId],
    queryFn: async () => (await academiesApi.mine()).data,
    enabled: Boolean(userId),
  });
}

export function useAcademy(academyId: string | undefined) {
  return useQuery({
    queryKey: [...academiesKey, "detail", academyId],
    queryFn: async () => (await academiesApi.get(academyId!)).data,
    enabled: Boolean(academyId),
  });
}

export function useAcademyLoad(academyId: string | undefined) {
  return useQuery({
    queryKey: [...academiesKey, "load", academyId],
    queryFn: async () => (await academiesApi.load(academyId!)).data,
    enabled: Boolean(academyId),
  });
}

/**
 * One wrapper for every academy write: refresh the academy queries and the
 * coach's player list, and say what happened in the reader's language.
 * `success` and `failure` are keys under `academy.toast`.
 */
export function useAcademyMutation<V>(mutationFn: (vars: V) => Promise<unknown>, success: string, failure: string) {
  const qc = useQueryClient();
  const { t } = useT();
  const { refresh } = useConnections();
  return useMutation({
    mutationFn,
    onSuccess: () => toast({ title: t(`academy.toast.${success}`) }),
    onError: () => toast({ title: t(`academy.toast.${failure}`), variant: "destructive" }),
    // Also after a failure: the usual cause is that the screen was out of date.
    onSettled: () => {
      refresh?.();
      return qc.invalidateQueries({ queryKey: academiesKey });
    },
  });
}
