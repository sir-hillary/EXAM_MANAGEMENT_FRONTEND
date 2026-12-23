import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { schedulingApi } from "../api/scheduling.api.js";
import { useAuth } from "../context/AuthContext";
import { invalidateTimetableQueries } from "../features/scheduling/scheduling.utils.js";

function useAccess() {
  const { user, role, roles = [] } = useAuth();
  const assigned = [role, ...roles];
  const admin = assigned.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value));
  const teacher = assigned.some((value) => ["teacher", "TEACHER"].includes(value));
  return { admin, teacher, accountId: user?.id };
}

export function useTimetableCoverage(id, enabled = true) {
  const { admin, teacher, accountId } = useAccess();
  return useQuery({
    queryKey: ["scheduling", "coverage", id, accountId, admin, teacher],
    queryFn: () => schedulingApi.timetableCoverage(id),
    enabled: Boolean(enabled && id && (admin || teacher)),
  });
}

export function useTimetablePalette(id, enabled = true) {
  const { admin, accountId } = useAccess();
  return useQuery({
    queryKey: ["scheduling", "palette", id, accountId, admin],
    queryFn: () => schedulingApi.timetablePalette(id),
    enabled: Boolean(enabled && id && admin),
    staleTime: 0,
  });
}

// Always submit the caller's original revision. A background refresh must
// never silently rebase pending edits onto another administrator's changes.
function useBuilderMutation(id, action, preview = false) {
  const { admin } = useAccess();
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["scheduling", action.name, id],
    retry: false,
    mutationFn: (input) => {
      if (!admin || !id) throw new Error("Select a timetable as a school administrator");
      return action(id, input);
    },
    onSuccess: preview ? undefined : (body) =>
      invalidateTimetableQueries(client, body.data.timetable_id ?? body.data.id),
    onError: (error) => {
      if (["TIMETABLE_REVISION_CONFLICT", "INVALID_TIMETABLE_STATE", "STALE_TIMETABLE_SLOT"]
        .includes(error.details?.code)) {
        return invalidateTimetableQueries(client, id);
      }
    },
  });
}

function saveRequirement(id, { allocationId, minimum_lessons, expected_revision }) {
  return schedulingApi.saveTimetableRequirement(id, allocationId, { minimum_lessons, expected_revision });
}

function removeRequirement(id, { allocationId, expected_revision }) {
  return schedulingApi.removeTimetableRequirement(id, allocationId, expected_revision);
}

export const useSaveTimetableRequirement = (id) => useBuilderMutation(id, saveRequirement);
export const useRemoveTimetableRequirement = (id) => useBuilderMutation(id, removeRequirement);
export const usePreviewTimetableEntries = (id) => useBuilderMutation(id, schedulingApi.previewTimetableEntries, true);
export const useBatchTimetableEntries = (id) => useBuilderMutation(id, schedulingApi.batchTimetableEntries);
export const useUpdateTimetableDates = (id) => useBuilderMutation(id, schedulingApi.updateTimetable);
export const usePublishTimetable = (id) => useBuilderMutation(id, schedulingApi.publishTimetable);
export const useReopenTimetable = (id) => useBuilderMutation(id, schedulingApi.reopenTimetable);
