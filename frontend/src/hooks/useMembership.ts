import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Membership } from "../types";

const NONE: Membership = { active: false, plan: null };

/** Plano Terra Fértil de quem está logado; sem login, nunca consulta a API. */
export function useMembership(userId?: string) {
  const query = useQuery({
    queryKey: ["membership", userId],
    queryFn: () => api.getMembership(),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  return { membership: userId ? (query.data ?? NONE) : NONE, isLoading: !!userId && query.isLoading };
}
