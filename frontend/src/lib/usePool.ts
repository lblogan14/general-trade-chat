import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/**
 * The shared preference-pool query. One definition so every consumer
 * (Watchlist, MarketData) shares the same key, retry, and error semantics.
 */
export function usePool() {
  return useQuery({ queryKey: ["pool"], queryFn: api.getPool, retry: false });
}
