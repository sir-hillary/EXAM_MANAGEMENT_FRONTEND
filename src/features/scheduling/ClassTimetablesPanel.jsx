import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { schedulingApi } from "../../api/scheduling.api.js";
import { useAuth } from "../../context/AuthContext";
import Dialog from "../../components/ui/Dialog.jsx";
import ConfirmDialog from "../../components/ui/ConfirmDialog.jsx";
import FormField from "../../components/ui/FormField.jsx";
import StatusBadge from "../../components/ui/StatusBadge.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import WeeklyCoverage from "./WeeklyCoverage.jsx";
import { useTimetableCoverage } from "../../hooks/useTimetableBuilder.js";
import TimetableBuilder from "./TimetableBuilder.jsx";
import TimetableWeek from "./TimetableWeek.jsx";
import TimetableFormDialog from "./TimetableFormDialog.jsx";
import TimetableEntryFormDialog from "./TimetableEntryFormDialog.jsx";
import {
  fetchAllPages, formatTimeRange, formatWeekday, invalidateTimetableQueries, labelOrId,
} from "./schedulingUtils.js";

const PAGE_SIZE = 20;
const STATUS_OPTIONS = ["", "DRAFT", "PUBLISHED", "REOPENED"];
const EDITABLE_STATUSES = ["DRAFT", "REOPENED"];

function LoadError({ query }) {
  if (!query.isError) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <span>{query.error?.message === "column timetable.revision does not exist"
        ? "The scheduling database is missing timetable revisions. Ask the administrator to verify migration 020, then retry."
        : query.error?.message || "Unable to load data."}</span>{" "}
      <button type="button" className="font-semibold underline" onClick={() => query.refetch()}>
        Retry
      </button>
    </div>
  );
}

const reopenSchema = z.object({
  reason: z.string().trim().min(1, "A reason is required").max(500, "Reason must be at most 500 characters"),
});

function revisionInput(timetable) {
  return typeof timetable.revision === "string" ? { expected_revision: timetable.revision } : {};
}

function ReopenTimetableDialog({ timetable, onClose }) {
  const queryClient = useQueryClient();
  const {
    register, handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(reopenSchema), defaultValues: { reason: "" } });

  const mutation = useMutation({
    mutationFn: (values) => schedulingApi.reopenTimetable(timetable.id, { reason: values.reason.trim(), ...revisionInput(timetable) }),
    onError: error => {
      if (error.status === 409) return invalidateTimetableQueries(queryClient, timetable.id);
    },
    onSuccess: async () => {
      await invalidateTimetableQueries(queryClient, timetable.id);
      onClose();
    },
  });

  return (
    <Dialog
      title="Reopen timetable"
      description="Reopening makes this timetable editable again. Published content stays in place until you change and republish it."
      onClose={mutation.isPending ? undefined : onClose}
      busy={mutation.isPending}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={handleSubmit((values) => {
          if (mutation.isPending) return;
          mutation.mutate(values);
        })}
      >
        {mutation.error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {mutation.error.message || "Unable to reopen this timetable. Please try again."}
          </p>
        )}
        <FormField label="Reason for reopening" htmlFor="reopen-reason" required error={errors.reason?.message}>
          <textarea id="reopen-reason" rows="3" maxLength="500" className="input-field" disabled={mutation.isPending} {...register("reason")} />
        </FormField>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary justify-center" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary justify-center" disabled={mutation.isPending} aria-busy={mutation.isPending || undefined}>
            {mutation.isPending ? "Reopening…" : "Reopen timetable"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function TimetableDetailDialog({ timetableId, isAdmin, onClose }) {
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    queryKey: ["scheduling", "timetable", timetableId],
    queryFn: () => schedulingApi.timetable(timetableId),
    enabled: Boolean(timetableId),
  });
  const conflictsQuery = useQuery({
    queryKey: ["scheduling", "conflicts", timetableId],
    queryFn: () => schedulingApi.timetableConflicts(timetableId),
    enabled: Boolean(timetableId),
  });

  const [formDialog, setFormDialog] = useState(null); // { kind: "dates" | "entry" | "reopen", entry? }
  const [builder, setBuilder] = useState(null);
  const [publishTarget, setPublishTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionError, setActionError] = useState("");

  const timetable = detailQuery.data;
  const editable = Boolean(isAdmin && timetable && EDITABLE_STATUSES.includes(timetable.status));
  const entries = Array.isArray(timetable?.entries) ? timetable.entries : [];
  const versioned = typeof timetable?.revision === "string";
  const coverageQuery = useTimetableCoverage(timetableId, versioned);
  const coverage = versioned && coverageQuery.isSuccess && coverageQuery.data?.revision === timetable.revision
    && coverageQuery.data.timetable_id === timetableId ? coverageQuery.data : null;
  const conflicts = conflictsQuery.data;
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const describeEntry = (entryId) => {
    const entry = entryById.get(entryId);
    if (!entry) return labelOrId(null, entryId);
    return `${formatWeekday(entry.day_of_week)} period ${entry.period} · ${labelOrId(entry.subject_name, entry.subject_id)}`;
  };

  const publishMutation = useMutation({
    mutationFn: () => typeof publishTarget.revision === "string"
      ? schedulingApi.publishTimetable(publishTarget.id, revisionInput(publishTarget))
      : schedulingApi.publishTimetable(publishTarget.id),
    onSuccess: async () => {
      setPublishTarget(null);
      setActionError("");
      await invalidateTimetableQueries(queryClient, timetable.id);
    },
    onError: (error) => {
      setPublishTarget(null);
      const subjects = error.details?.code === "WEEKLY_REQUIREMENTS_UNSATISFIED" ? error.details.subjects : [];
      const missing = subjects?.map(row => `${row.subject_name} needs ${row.remaining_lessons} more`).join(", ");
      setActionError([error.message || "Unable to publish this timetable.", missing].filter(Boolean).join(". "));
      return invalidateTimetableQueries(queryClient, timetable.id);
    },
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (entryId) => schedulingApi.deleteTimetableEntry(timetable.id, entryId),
    onSuccess: async () => {
      setDeleteTarget(null);
      await invalidateTimetableQueries(queryClient, timetable.id);
    },
    onError: (error) => {
      setActionError(error.message || "Unable to remove this entry.");
      queryClient.invalidateQueries({ queryKey: ["scheduling", "timetable", timetable.id] });
    },
  });

  const closeFormDialog = () => setFormDialog(null);

  return (
    <>
      <Dialog title={timetable ? labelOrId(timetable.class_name, timetable.class_id) : "Class timetable"} onClose={onClose} width="xl"
        headerAction={<button type="button" className="btn-secondary min-h-11" onClick={onClose}>Close</button>}>
        {detailQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading timetable…</p>}
        <LoadError query={detailQuery} />
        {actionError && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {actionError}
          </p>
        )}
        {detailQuery.isSuccess && timetable && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <StatusBadge status={timetable.status} />
              <span>
                Effective {timetable.effective_from || "—"} to {timetable.effective_to || "open-ended"}
              </span>
            </div>

            {isAdmin && timetable.status === "PUBLISHED" && (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                This timetable is published and read-only. Reopen it with a reason to make changes.
              </p>
            )}

            {editable && (
              <div className="flex flex-wrap gap-2" aria-label="Timetable actions">
                {typeof timetable.revision === "string" && (
                  <button type="button" className="btn-primary" onClick={() => setBuilder(timetable)}>Open builder</button>
                )}
                <button type="button" className="btn-secondary inline-flex items-center gap-1.5" onClick={() => setFormDialog({ kind: "dates", timetable })}>
                  <Pencil size={15} aria-hidden="true" /> Edit dates
                </button>
                <button type="button" className="btn-primary inline-flex items-center gap-1.5" onClick={() => setFormDialog({ kind: "entry" })}>
                  <Plus size={15} aria-hidden="true" /> Add entry
                </button>
                <button
                  type="button"
                  className="btn-primary inline-flex items-center gap-1.5"
                  disabled={versioned && !coverage?.requirements_satisfied}
                  onClick={() => { setActionError(""); setPublishTarget(timetable); }}
                >
                  Publish timetable
                </button>
              </div>
            )}
            {isAdmin && timetable.status === "PUBLISHED" && (
              <div className="flex flex-wrap gap-2" aria-label="Timetable actions">
                <button type="button" className="btn-secondary inline-flex items-center gap-1.5" onClick={() => setFormDialog({ kind: "reopen", timetable })}>
                  Reopen timetable
                </button>
              </div>
            )}

            {versioned && (coverage ? (
              <WeeklyCoverage coverage={coverage} editable={editable} />
            ) : coverageQuery.isFetching ? (
              <p role="status">Loading weekly coverage…</p>
            ) : (
              <p role="alert" className="text-sm text-amber-900">
                {coverageQuery.isError ? "Unable to load weekly coverage." : "Coverage and timetable revisions differ."}{" "}
                <button type="button" className="font-semibold underline"
                  onClick={() => invalidateTimetableQueries(queryClient, timetableId)}>Refresh timetable</button>
              </p>
            ))}

            <TimetableWeek key={timetable.id} timetable={timetable} entries={entries} editable={editable}
              onEdit={(entry) => setFormDialog({ kind: "entry", entry })}
              onRemove={setDeleteTarget} onRefresh={() => detailQuery.refetch()}>
              {entries.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title={editable ? "No entries yet" : "No entries"}
                  description="This timetable has no period entries."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                      <span className="font-medium text-slate-800">
                        {formatWeekday(entry.day_of_week)} · Period {entry.period}
                      </span>
                      <span className="text-slate-600">
                        {labelOrId(entry.subject_name, entry.subject_id)}
                        {entry.teacher_name ? ` · ${entry.teacher_name}` : ""}
                      </span>
                      <span className="text-slate-600">{formatTimeRange(entry.start_time, entry.end_time)}</span>
                      <span className="text-slate-500">{entry.venue || ""}</span>
                      {editable && (
                        <span className="flex gap-1">
                          <button
                            type="button"
                            className="btn-secondary inline-flex min-h-9 items-center gap-1 px-2.5"
                            onClick={() => setFormDialog({ kind: "entry", entry })}
                            aria-label={`Edit ${formatWeekday(entry.day_of_week)} period ${entry.period} entry`}
                          >
                            <Pencil size={14} aria-hidden="true" /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn-secondary inline-flex min-h-9 items-center gap-1 px-2.5 text-red-700"
                            onClick={() => setDeleteTarget(entry)}
                            aria-label={`Remove ${formatWeekday(entry.day_of_week)} period ${entry.period} entry`}
                          >
                            <Trash2 size={14} aria-hidden="true" /> Remove
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </TimetableWeek>

            <section aria-label="Timetable conflict diagnostics" className="rounded-lg bg-slate-50 p-3">
              <h3 className="text-sm font-semibold text-slate-900">Conflict diagnostics</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Diagnostics only — publication always revalidates entries and assignments on the server.
              </p>
              {conflictsQuery.isLoading && <p role="status" className="mt-1 text-sm text-slate-500">Checking conflicts…</p>}
              {conflictsQuery.isError && (
                <p role="alert" className="mt-1 text-sm text-red-700">
                  Unable to load conflict diagnostics.{" "}
                  <button type="button" className="font-semibold underline" onClick={() => conflictsQuery.refetch()}>
                    Retry
                  </button>
                </p>
              )}
              {conflictsQuery.isSuccess && conflicts && (
                (conflicts.class_conflicts?.length ?? 0) + (conflicts.teacher_conflicts?.length ?? 0)
                  + (conflicts.ineffective_assignments?.length ?? 0) === 0 ? (
                  <p className="mt-1 text-sm text-slate-600">No conflicts reported for this timetable.</p>
                ) : (
                  <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                    {(conflicts.class_conflicts ?? []).map((c, i) => (
                      <li key={`class-${i}`}>Class overlap on {formatWeekday(c.day_of_week)}: {(c.entry_ids ?? []).map(describeEntry).join(", ")}</li>
                    ))}
                    {(conflicts.teacher_conflicts ?? []).map((c, i) => (
                      <li key={`teacher-${i}`}>Teacher double-booked: {describeEntry(c.entry_id)}</li>
                    ))}
                    {(conflicts.ineffective_assignments ?? []).map((c, i) => (
                      <li key={`ineffective-${i}`}>Assignment not effective for the full period: {describeEntry(c.entry_id)}</li>
                    ))}
                  </ul>
                )
              )}
            </section>
          </div>
        )}
      </Dialog>

      {builder && isAdmin && (
        <TimetableBuilder initial={builder} current={timetable} onClose={() => setBuilder(null)} />
      )}
      {formDialog?.kind === "dates" && (
        <TimetableFormDialog timetable={formDialog.timetable} onClose={closeFormDialog} />
      )}
      {formDialog?.kind === "entry" && (
        <TimetableEntryFormDialog timetable={timetable} entry={formDialog.entry || null} onClose={closeFormDialog} />
      )}
      {formDialog?.kind === "reopen" && (
        <ReopenTimetableDialog timetable={formDialog.timetable} onClose={closeFormDialog} />
      )}

      <ConfirmDialog
        isOpen={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        onConfirm={() => publishMutation.mutate()}
        title="Publish timetable?"
        message="Publication revalidates every entry, teacher assignment and weekly minimum on the server. If validation passes, this timetable becomes read-only until it is reopened with a reason."
        confirmLabel="Publish timetable"
        tone="primary"
        isLoading={publishMutation.isPending}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteEntryMutation.mutate(deleteTarget?.id)}
        title="Remove this entry?"
        message={deleteTarget
          ? `${formatWeekday(deleteTarget.day_of_week)} period ${deleteTarget.period} · ${labelOrId(deleteTarget.subject_name, deleteTarget.subject_id)} will be removed from this timetable.`
          : ""}
        confirmLabel="Remove entry"
        tone="danger"
        isLoading={deleteEntryMutation.isPending}
      />
    </>
  );
}

export default function ClassTimetablesPanel() {
  const { role, roles = [] } = useAuth();
  const isAdmin = roles.some((v) => ["admin", "SCHOOL_ADMIN"].includes(v)) || role === "admin" || role === "SCHOOL_ADMIN";
  const [page, setPage] = useState(1);
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  const classesQuery = useQuery({
    queryKey: ["scheduling", "classes", "labels"],
    queryFn: () => fetchAllPages((params) => schedulingApi.classes(params)),
  });
  const classes = classesQuery.data?.rows ?? [];

  const timetablesQuery = useQuery({
    queryKey: ["scheduling", "timetables", { page, limit: PAGE_SIZE, class_id: classId || undefined, status: status || undefined }],
    queryFn: () => schedulingApi.timetables({ page, limit: PAGE_SIZE, class_id: classId || undefined, status: status || undefined }),
  });
  const rows = Array.isArray(timetablesQuery.data?.data) ? timetablesQuery.data.data : [];

  const resetPage = (apply) => {
    apply();
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="schedule-panel flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3" aria-label="Timetable filters">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Class</span>
            <select
              className="input-field min-w-52"
              value={classId}
              onChange={(event) => resetPage(() => setClassId(event.target.value))}
              aria-label="Filter by class"
            >
              <option value="">All classes</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {labelOrId(klass.name, klass.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Status</span>
            <select
              className="input-field min-w-44"
              value={status}
              onChange={(event) => resetPage(() => setStatus(event.target.value))}
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option || "all"} value={option}>
                  {option || "All statuses"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {isAdmin && (
          <button type="button" className="btn-primary inline-flex items-center gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Create timetable
          </button>
        )}
      </div>

      {timetablesQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading timetables…</p>}
      <LoadError query={timetablesQuery} />

      {timetablesQuery.isSuccess && rows.length === 0 && (
        <EmptyState icon={CalendarDays} title="No timetables found" description="No class timetables match the current filters." />
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="schedule-records table-compact w-full min-w-[640px]">
            <thead>
              <tr>
                <th>Class</th>
                <th>Status</th>
                <th>Effective</th>
                <th>Entries</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((timetable) => (
                <tr key={timetable.id}>
                  <td data-label="Class" className="font-medium text-slate-800">{labelOrId(timetable.class_name, timetable.class_id)}</td>
                  <td data-label="Status"><StatusBadge status={timetable.status} /></td>
                  <td data-label="Effective">
                    {timetable.effective_from || "—"} to {timetable.effective_to || "open-ended"}
                  </td>
                  <td data-label="Entries">{typeof timetable.entry_count === "number" ? timetable.entry_count : "—"}</td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      className="btn-secondary inline-flex items-center gap-1.5"
                      onClick={() => setSelectedId(timetable.id)}
                      aria-label={`View timetable for ${labelOrId(timetable.class_name, timetable.class_id)}`}
                    >
                      <Eye size={15} aria-hidden="true" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination meta={timetablesQuery.data?.meta} page={page} onPageChange={setPage} />

      {selectedId && (
        <TimetableDetailDialog timetableId={selectedId} isAdmin={isAdmin} onClose={() => setSelectedId(null)} />
      )}
      {createOpen && <TimetableFormDialog onClose={() => setCreateOpen(false)} />}
    </div>
  );
}
