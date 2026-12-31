import { useQuery } from "@tanstack/react-query";

export function useFamily(key, load) {
  return useQuery({
    queryKey: ["family", ...key],
    queryFn: ({ signal }) => load(signal),
    gcTime: 0,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchInterval: (q) => (q.state.error ? false : 60000),
  });
}
