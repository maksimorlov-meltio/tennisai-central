import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { parentApi } from "@/api/endpoints/parent";
import { useAuth } from "@/auth/AuthContext";
import { useConnections } from "@/store/ConnectionStore";
import type { ConnectedPlayer } from "@/types";

export const parentQueryKeys = {
  children: (parentId: string) => ["parent", parentId, "children"] as const,
  trainings: (parentId: string, childId: string) => ["parent", parentId, "trainings", childId] as const,
};

export function useParentChildren() {
  const { user } = useAuth();
  return useQuery({
    queryKey: parentQueryKeys.children(user?.id ?? ""),
    queryFn: async () => (await parentApi.getChildren()).data,
    enabled: user?.role === "observer",
  });
}

export function useChildTrainings(childId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: parentQueryKeys.trainings(user?.id ?? "", childId),
    queryFn: async () => (await parentApi.getChildTrainings(childId)).data,
    enabled: user?.role === "observer" && childId !== "",
  });
}

/**
 * The players a shared page (calendar, tournaments) should offer. For a parent
 * that is the server's list of children, which covers a guardian with no
 * connection and leaves out a connection the server will not honour. Everyone
 * else gets their connected players, as before.
 */
export function useLinkedPlayers(): ConnectedPlayer[] {
  const { user } = useAuth();
  const { connectedPlayers } = useConnections();
  const { data: children } = useParentChildren();
  const isParent = user?.role === "observer";
  return useMemo(() => {
    if (!isParent || !children?.length) return connectedPlayers;
    return children.map((c) => ({
      id: c.id,
      playerPublicId: c.publicId,
      firstName: c.firstName,
      lastName: c.lastName,
      connectedSince: connectedPlayers.find((p) => p.id === c.id)?.connectedSince ?? "",
    }));
  }, [isParent, children, connectedPlayers]);
}
