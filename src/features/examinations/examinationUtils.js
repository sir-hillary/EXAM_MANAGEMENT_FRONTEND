import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

export const PAGE_SIZE = 20;
export const examinationPageParams = (pageNumber, search) => ({
  page: pageNumber,
  limit: PAGE_SIZE,
  ...(search ? { search } : {}),
});
export const rowsOf = (result) => result?.data ?? [];
export const shortId = (id) => id ? id.slice(0, 8) : "—";

export function useExaminationMutation(successMessage, related = []) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (operation) => operation(),
    onSuccess: async () => {
      await Promise.all(["examinations", ...related].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ));
      toast.success(successMessage);
    },
    onError: (error) => toast.error(error?.message || "The request could not be completed."),
  });
}
