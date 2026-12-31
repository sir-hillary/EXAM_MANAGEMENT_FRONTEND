import { allPages } from "../../api/examinationTemplates.api";
import "../examinations/examWorkspace.css";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Clock3, Copy, ExternalLink, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { assessmentsApi } from "../../api/assessments.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import PageHeader from "../../components/ui/PageHeader";
import {
  assessmentErrorMessage,
  formatAssessmentDate,
  paperStatusClasses,
  paperStatusLabel,
  paperWorkspaceHref,
} from "./assessmentUtils.js";
import { reopenPaperSchema } from "./assessmentSchemas.js";

const PAGE_SIZE = 100;

function HistoryDialog({ events, loading, error, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="submission-history-title" className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="submission-history-title" className="text-lg font-semibold text-slate-900">Submission history</h2>
            <p className="mt-1 text-sm text-slate-600">Append-only submission and reopening events returned by the backend.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Close</button>
        </div>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading history…</p> : null}
        {error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{assessmentErrorMessage(error)}</p> : null}
        {!loading && !error && events.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No submission events have been recorded.</p> : null}
        <ol className="mt-4 space-y-3">
          {events.map((event) => (
            <li key={event.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{event.event_type === "REOPENED" ? "Paper reopened" : "Paper submitted"}</span>
                <time className="text-xs text-slate-500">{formatAssessmentDate(event.occurred_at)}</time>
              </div>
              <p className="mt-2 text-sm text-slate-600">Actor ID: {event.actor_user_id}</p>
              {event.reason ? <p className="mt-1 text-sm text-slate-700">Reason: {event.reason}</p> : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function ReopenDialog({ row, onClose, onConfirm, pending, error }) {
  const [reason, setReason] = useState("");
  const parsed = reopenPaperSchema.safeParse({ reason });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="reopen-paper-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed.success) onConfirm(parsed.data);
        }}
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="reopen-paper-title" className="text-lg font-semibold text-slate-900">Reopen submitted paper?</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          This removes the teacher editing lock for this paper. Existing submitted marks and audit history are retained. Current status: <strong>{paperStatusLabel(row.status)}</strong>.
        </p>
        <label htmlFor="reopen-reason" className="mt-4 block text-sm font-medium text-slate-800">Reason for reopening</label>
        <textarea
          id="reopen-reason"
          value={reason}
          maxLength={1000}
          required
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
        />
        {!parsed.success && reason.length > 0 ? <p className="mt-1 text-sm text-red-700">{parsed.error.issues[0]?.message}</p> : null}
        {error ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{assessmentErrorMessage(error)}</p> : null}
        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button type="button" onClick={onClose} disabled={pending} className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={!parsed.success || pending} className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
            {pending ? "Reopening…" : "Confirm reopen"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AssessmentManagement() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ examinationId: "", classId: "", status: "", subject: "" });
  const [historyRow, setHistoryRow] = useState(null);
  const [reopenRow, setReopenRow] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState("");
  const params = useMemo(() => ({
    page,
    limit: PAGE_SIZE,
    ...(filters.examinationId ? { examinationId: filters.examinationId } : {}),
    ...(filters.classId ? { classId: filters.classId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  }), [filters.classId, filters.examinationId, filters.status, page]);

  const papersQuery = useQuery({
    queryKey: ["assessment-management", "papers", params],
    queryFn: () => assessmentsApi.schoolPapers(params),
  });
  const examinationsQuery = useQuery({
    queryKey: ["assessment-management", "examinations"],
    queryFn: () => allPages(examinationsApi.list, { workflow: "CLASS" }),
  });
  const classesQuery = useQuery({
    queryKey: ["assessment-management", "classes", filters.examinationId],
    queryFn: () => allPages((params) => examinationsApi.classes(filters.examinationId, params)),
    enabled: Boolean(filters.examinationId),
  });
  const historyQuery = useQuery({
    queryKey: ["assessment-management", "history", historyRow?.examination_id, historyRow?.class_id, historyRow?.paper_id],
    queryFn: () => assessmentsApi.submissionHistory(historyRow.examination_id, historyRow.class_id, historyRow.paper_id),
    enabled: Boolean(historyRow),
  });
  const reopenMutation = useMutation({
    mutationFn: ({ row, body }) => assessmentsApi.reopenPaper(row.examination_id, row.class_id, row.paper_id, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["assessment-management"] });
      await queryClient.invalidateQueries({ queryKey: ["assigned-papers"] });
      setReopenRow(null);
    },
  });

  const records = papersQuery.data?.data ?? [];
  const visibleRecords = records.filter((row) => !filters.subject || row.subject_id === filters.subject);
  const subjects = [...new Map(records.map((row) => [row.subject_id, row.subject_name])).entries()];
  const meta = papersQuery.data?.meta;
  const examinationOptions = examinationsQuery.data ?? [];
  const classOptions = classesQuery.data ?? [];
  const setFilter = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value, ...(key === "examinationId" ? { classId: "" } : {}) }));
  };
  const copyTeacherLink = async (row) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable");
      const link = new URL(paperWorkspaceHref(row), window.location.origin).toString();
      await navigator.clipboard.writeText(link);
      setCopyFeedback(`Direct paper link copied for ${row.paper_title}.`);
    } catch {
      setCopyFeedback("Could not copy the paper link. Open the paper and copy its address to share with the assigned teacher.");
    }
  };

  return (
    <div className="exam-workspace mx-auto w-full max-w-7xl space-y-5">
      <PageHeader
        action={<Link className="btn-primary" to="/assessments/division">Division papers</Link>}
        title="Assessment management"
        description="Monitor paper completion, inspect audit history and reopen submitted papers when required."
      />

      <section aria-label="Assessment filters" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-slate-700">
          Examination
          <select value={filters.examinationId} onChange={(event) => setFilter("examinationId", event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">All examinations</option>
            {examinationOptions.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Class
          <select value={filters.classId} onChange={(event) => setFilter("classId", event.target.value)} disabled={!filters.examinationId || classesQuery.isLoading} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100">
            <option value="">All classes</option>
            {classOptions.map((item) => {
              const id = item.class_id ?? item.id;
              return <option key={id} value={id}>{item.class_name ?? item.name}</option>;
            })}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Status
          <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Subject on this page
          <select value={filters.subject} onChange={(event) => setFilter("subject", event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">All subjects</option>
            {subjects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
          Examination, class and status are server filters. Subject filtering applies to the returned page; the backend does not provide a teacher filter or teacher identity in this listing.
        </p>
      </section>
      {examinationsQuery.isError ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Could not load examination filter options: {assessmentErrorMessage(examinationsQuery.error)}
          <button type="button" onClick={() => examinationsQuery.refetch()} className="ml-2 font-semibold underline">Retry</button>
        </p>
      ) : null}
      {classesQuery.isError ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Could not load class filter options: {assessmentErrorMessage(classesQuery.error)}
          <button type="button" onClick={() => classesQuery.refetch()} className="ml-2 font-semibold underline">Retry</button>
        </p>
      ) : null}
      {copyFeedback ? <p role="status" aria-live="polite" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">{copyFeedback}</p> : null}

      {papersQuery.isLoading ? <div role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">Loading paper assessments…</div> : null}
      {papersQuery.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Unable to load paper assessments</p>
          <p className="mt-1">{assessmentErrorMessage(papersQuery.error)}</p>
          <button type="button" onClick={() => papersQuery.refetch()} className="mt-3 rounded-lg border border-red-300 px-3 py-2 font-semibold hover:bg-red-100">Retry</button>
        </div>
      ) : null}

      {!papersQuery.isLoading && !papersQuery.isError ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              {visibleRecords.length} paper{visibleRecords.length === 1 ? "" : "s"} shown on this page · {meta?.total ?? 0} matching server records
            </p>
            <p className="text-xs text-slate-500">Page {meta?.page ?? page} of {Math.max(1, meta?.total_pages ?? 1)}</p>
          </div>
          {visibleRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
              <AlertCircle size={25} className="mx-auto text-slate-400" />
              <h2 className="mt-3 font-semibold text-slate-900">No paper assessments found</h2>
              <p className="mt-1 text-sm text-slate-600">Change the selected filters or wait for examination papers to be configured.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {visibleRecords.map((row) => (
                <article key={row.paper_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold text-slate-900">{row.paper_title}</h2>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${paperStatusClasses(row.status)}`}>{paperStatusLabel(row.status)}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-700">{row.examination_title} · {row.class_name} · {row.subject_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{row.paper_code} · Maximum {row.configured_maximum_marks}</p>
                      <p className="mt-2 text-sm text-slate-600">
                        {row.resolved_count} resolved of {row.roster_count} learners
                        {Number(row.missing_count) > 0 ? ` · ${row.missing_count} missing` : ""}
                        {Number(row.incomplete_count) > 0 ? ` · ${row.incomplete_count} incomplete` : ""}
                        {row.is_complete ? " · Ready for submission" : ""}
                      </p>
                      {Number(row.roster_count) > 0 && <progress className="exam-progress" aria-label={row.paper_title+" completion"} value={row.resolved_count} max={row.roster_count} />}
                      {row.submitted_at ? <p className="mt-1 text-xs text-slate-500">Submitted {formatAssessmentDate(row.submitted_at)}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={paperWorkspaceHref(row)}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink size={15} aria-hidden="true" /> Open paper
                      </Link>
                      <button type="button" onClick={() => copyTeacherLink(row)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50">
                        <Copy size={15} aria-hidden="true" /> Copy teacher link
                      </button>
                      <button type="button" onClick={() => setHistoryRow(row)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                        <Clock3 size={15} aria-hidden="true" /> Submission history
                      </button>
                      {row.status === "SUBMITTED" ? (
                        <button type="button" onClick={() => { reopenMutation.reset(); setReopenRow(row); }} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                          <RotateCcw size={15} aria-hidden="true" /> Reopen
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <nav aria-label="Assessment pages" className="flex items-center justify-between">
            <button type="button" disabled={(meta?.page ?? page) <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40">Previous</button>
            <span className="text-sm text-slate-600">{meta?.page ?? page} / {Math.max(1, meta?.total_pages ?? 1)}</span>
            <button type="button" disabled={(meta?.page ?? page) >= (meta?.total_pages ?? 1)} onClick={() => setPage((current) => current + 1)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40">Next</button>
          </nav>
        </>
      ) : null}

      {historyRow ? <HistoryDialog events={historyQuery.data?.data ?? []} loading={historyQuery.isLoading} error={historyQuery.error} onClose={() => setHistoryRow(null)} /> : null}
      {reopenRow ? (
        <ReopenDialog
          row={reopenRow}
          pending={reopenMutation.isPending}
          error={reopenMutation.error}
          onClose={() => setReopenRow(null)}
          onConfirm={(body) => reopenMutation.mutate({ row: reopenRow, body })}
        />
      ) : null}
    </div>
  );
}
