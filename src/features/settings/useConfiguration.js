import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { configurationApi } from "../../api/configuration.api";

export function useConfiguration() {
  const { role, user, roles = [role] } = useAuth();
  const enabled = roles.some(value => ["admin", "SCHOOL_ADMIN"].includes(value));
  const key = ["school-configuration", user?.id, role];
  const query = useQuery({
    queryKey: key,
    queryFn: configurationApi.read,
    enabled,
    staleTime: 30000,
    retry: false,
  });
  return { query, key, enabled };
}
