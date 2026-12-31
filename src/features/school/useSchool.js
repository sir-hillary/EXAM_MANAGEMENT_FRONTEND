import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { school, catalog } from "../../api/school.api";
import { useAuth } from "../../context/AuthContext";
export function useSchool(path, parent, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["school", user?.id ?? user?.email, path, parent],
    enabled: enabled && !!path,
    queryFn: () => (path.startsWith("@") ? catalog(path.slice(1), parent) : school(path)),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
}
export function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["school"],
    mutationFn: (fn) => fn(),
    gcTime: 0,
    onSuccess: async () => {
      await Promise.all(
        ["school", "academic", "attendance", "dashboard", "identity", "examinations", "assessment-paper"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Changes saved");
    },
  });
}
