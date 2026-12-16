import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useAcademicMutation(onSuccess) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (operation) => operation(),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["academic"] }),
        queryClient.invalidateQueries({ queryKey: ["learner-account"] }),
      ]);
      onSuccess?.(result);
    },
  });
}
