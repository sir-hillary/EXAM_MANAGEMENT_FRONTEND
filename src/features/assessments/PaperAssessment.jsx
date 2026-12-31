import RosterFinder from "./RosterFinder";
import "../examinations/examWorkspace.css";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock3, Save, Send } from "lucide-react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { assessmentsApi } from "../../api/assessments.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import {
  assessmentErrorMessage,
  formatAssessmentDate,
  paperStatusClasses,
  paperStatusLabel,
  readableBatchError,
} from "./assessmentUtils.js";
import { assessmentDraftSchema, assessmentOutcomes } from "./assessmentSchemas.js";

const PAGE_SIZE = 100;

function draftFromRecord(record) {
  return {
    assessment_outcome: record?.assessment_outcome ?? "ASSESSED",
    marks_obtained: record?.assessment_outcome === "ABSENT"
      ? "0"
      : record?.marks_obtained == null
        ? ""
        : String(record.marks_obtained),
    reason: record?.reason ?? "",
  };
}

function parsedDraft(draft, maximumMarks) {
  return assessmentDraftSchema(maximumMarks).safeParse({
    assessment_outcome: draft.assessment_outcome,
    marks_obtained: draft.marks_obtained,
    reason: draft.reason,
  });
}

function AssessmentHistoryDialog({ learner, history, loading, error, onClose }) {
  const rows = history?.data ?? [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="assessment-history-title" className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="assessment-history-title" className="text-lg font-semibold text-slate-900">Assessment history</h2>
            <p className="mt-1 text-sm text-slate-600">{learner.admission_number} · {learner.first_name} {learner.last_name}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Close</button>
        </div>
        {loading ? <p role="status" className="py-8 text-center text-sm text-slate-500">Loading assessment history…</p> : null}
        {error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{assessmentErrorMessage(error)}</p> : null}
        {!loading && !error && rows.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No prior assessment changes are recorded for this learner and paper.</p> : null}
        <ol className="mt-4 space-y-3">
          {rows.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{entry.previous_outcome ? "Assessment updated" : "Initial assessment"}</span>
                <time className="text-xs text-slate-500">{formatAssessmentDate(entry.changed_at)}</time>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {entry.previous_outcome
                  ? `${entry.previous_outcome} ${entry.previous_marks ?? "—"} / ${entry.previous_maximum_marks ?? "—"} → `
                  : ""}
                {entry.new_outcome} {entry.new_marks ?? "—"} / {entry.new_maximum_marks}
              </p>
              <p className="mt-1 text-xs text-slate-500">Actor ID: {entry.actor_user_id}</p>
              {entry.new_reason ? <p className="mt-1 text-sm text-slate-600">Assessment explanation: {entry.new_reason}</p> : null}
              {entry.reason ? <p className="mt-1 text-sm text-slate-600">Change reason: {entry.reason}</p> : null}
            </li>
          ))}
        </ol>
        {history?.meta?.total_pages > 1 ? <p className="mt-4 text-xs text-slate-500">Showing the first 100 entries of {history.meta.total} history records.</p> : null}
      </section>
    </div>
  );
}

export default function PaperAssessment() {
  const { examinationId, classId, subjectId, paperId } = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState({});
  const [learnerLabels, setLearnerLabels] = useState({});
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [historyLearner, setHistoryLearner] = useState(null);
  const markInputs = useRef([]);

  const examinationQuery = useQuery({
    queryKey: ["assessment-paper", "examination", examinationId],
    queryFn: () => examinationsApi.get(examinationId),
  });
  const paperQuery = useQuery({
    queryKey: ["assessment-paper", "configuration", examinationId, classId, subjectId],
    queryFn: () => examinationsApi.papers(examinationId, classId, subjectId, { page: 1, limit: 100 }),
  });
  const rosterQuery = useQuery({
    queryKey: ["assessment-paper", "roster", examinationId, classId, subjectId, paperId, page],
    queryFn: () => assessmentsApi.roster(examinationId, classId, subjectId, paperId, { page, limit: PAGE_SIZE }),
  });
  const statusQuery = useQuery({
    queryKey: ["assessment-paper", "status", examinationId, classId, paperId],
    queryFn: () => assessmentsApi.status(examinationId, classId, paperId),
  });
  const historyQuery = useQuery({
    queryKey: ["assessment-paper", "history", examinationId, classId, paperId, historyLearner?.learner_id],
    queryFn: () => assessmentsApi.assessmentHistory(examinationId, classId, paperId, historyLearner.learner_id, { page: 1, limit: 100 }),
    enabled: Boolean(historyLearner),
  });

  const invalidatePaper = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["assessment-paper", "roster", examinationId, classId, subjectId, paperId] }),
      queryClient.invalidateQueries({ queryKey: ["assessment-paper", "status", examinationId, classId, paperId] }),
      queryClient.invalidateQueries({ queryKey: ["assigned-papers"] }),
      queryClient.invalidateQueries({ queryKey: ["assessment-management", "papers"] }),
      queryClient.invalidateQueries({ queryKey: ["result-review", "readiness", examinationId, classId] }),
      queryClient.invalidateQueries({ queryKey: ["result-review", "results", examinationId, classId] }),
    ]);
  };
  const saveSingle = useMutation({
    mutationFn: ({ learnerId, body }) =>
      assessmentsApi.saveDraft(examinationId, classId, subjectId, paperId, learnerId, body),
    onSuccess: async (_result, variables) => {
      setDrafts((current) => {
        const next = { ...current };
        delete next[variables.learnerId];
        return next;
      });
      setLearnerLabels((current) => {
        const next = { ...current };
        delete next[variables.learnerId];
        return next;
      });
      setActionError("");
      setSuccessMessage("Learner assessment saved.");
      toast.success("Assessment saved");
      await invalidatePaper();
    },
    onError: (error) => setActionError(readableBatchError(error, [
      ...(rosterQuery.data?.data ?? []),
      ...Object.values(learnerLabels),
    ])),
  });
  const saveBatch = useMutation({
    mutationFn: ({ entries }) =>
      assessmentsApi.saveBatch(examinationId, classId, subjectId, paperId, { entries }),
    onSuccess: async (_result, variables) => {
      setDrafts((current) => {
        const next = { ...current };
        variables.learnerIds.forEach((id) => delete next[id]);
        return next;
      });
      setLearnerLabels((current) => {
        const next = { ...current };
        variables.learnerIds.forEach((id) => delete next[id]);
        return next;
      });
      setActionError("");
      setSuccessMessage(`${variables.learnerIds.length} learner assessment${variables.learnerIds.length === 1 ? "" : "s"} saved.`);
      toast.success("Draft assessments saved");
      await invalidatePaper();
    },
    onError: (error) => {
      setActionError(readableBatchError(error, [
        ...(rosterQuery.data?.data ?? []),
        ...Object.values(learnerLabels),
      ]));
    },
  });
  const submit = useMutation({
    mutationFn: () => assessmentsApi.submitPaper(examinationId, classId, subjectId, paperId),
    onSuccess: async () => {
      setShowSubmitConfirmation(false);
      setActionError("");
      setSuccessMessage("Paper submitted. Ordinary teacher editing is now locked.");
      toast.success("Paper submitted");
      await invalidatePaper();
    },
    onError: (error) => setActionError(assessmentErrorMessage(error)),
  });

  const exam = examinationQuery.data?.data;
  const paper = paperQuery.data?.data?.find((item) => item.id === paperId);
  const roster = rosterQuery.data?.data ?? [];
  const status = statusQuery.data?.data;
  const maximumMarks = Number(paper?.maximum_marks);
  const statusValue = status?.status ?? "DRAFT";
  const { role } = useAuth();
  const isTeacher = role === "teacher" || role === "TEACHER";
  const canEdit = isTeacher && statusValue !== "SUBMITTED";
  const saving = saveSingle.isPending || saveBatch.isPending || submit.isPending;
  const dirtyIds = Object.keys(drafts);
  const dirtyCount = dirtyIds.length;
  const draftResults = dirtyIds.map((id) => [id, parsedDraft(drafts[id], maximumMarks)]);
  const hasInvalidDraft = draftResults.some(([, result]) => !result.success);
  const entries = draftResults
    .filter(([, result]) => result.success)
    .map(([learnerId, result]) => ({ learner_id: learnerId, ...result.data }));
  const rosterMeta = rosterQuery.data?.meta;
  const totalRoster = Number(status?.roster_count ?? rosterMeta?.total ?? 0);
  const resolvedCount = Number(status?.resolved_count ?? 0);
  const missingCount = Number(status?.missing_count ?? Math.max(0, totalRoster - resolvedCount));
  const incompleteCount = Number(status?.incomplete_count ?? 0);
  const unresolvedCount = missingCount + incompleteCount;
  const historyLearnerId = historyLearner?.learner_id;
  const className = searchParams.get("className") || `Class ${classId}`;
  const subjectName = searchParams.get("subjectName") || `Subject ${subjectId}`;
  const queryError = examinationQuery.error || paperQuery.error || rosterQuery.error || statusQuery.error;

  useEffect(() => {
    if (dirtyCount === 0) return undefined;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const confirmInternalNavigation = (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      const target = new URL(link.href, window.location.href);
      if (target.origin !== window.location.origin || target.pathname === window.location.pathname) return;
      if (!window.confirm("You have unsaved assessment changes. Leave this paper without saving?")) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const confirmHistoryNavigation = () => {
      if (!window.confirm("You have unsaved assessment changes. Leave this paper without saving?")) {
        window.history.go(1);
      }
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("click", confirmInternalNavigation, true);
    window.addEventListener("popstate", confirmHistoryNavigation);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", confirmInternalNavigation, true);
      window.removeEventListener("popstate", confirmHistoryNavigation);
    };
  }, [dirtyCount]);

  const updateDraft = (row, field, value) => {
    setActionError("");
    setSuccessMessage("");
    setLearnerLabels((current) => ({
      ...current,
      [row.learner_id]: {
        learner_id: row.learner_id,
        admission_number: row.admission_number,
        first_name: row.first_name,
        last_name: row.last_name,
      },
    }));
    setDrafts((current) => {
      const learnerId = row.learner_id;
      const baseline = draftFromRecord(row);
      const previous = current[learnerId] ?? baseline;
      let next = { ...previous, [field]: value };
      if (field === "assessment_outcome") {
        next = {
          assessment_outcome: value,
          marks_obtained: value === "ABSENT" ? "0" : "",
          reason: "",
        };
      }
      if (JSON.stringify(next) === JSON.stringify(baseline)) {
        const updated = { ...current };
        delete updated[learnerId];
        return updated;
      }
      return { ...current, [learnerId]: next };
    });
  };

  const queryPending = examinationQuery.isLoading || paperQuery.isLoading || rosterQuery.isLoading || statusQuery.isLoading;
  if (queryPending) {
    return <div role="status" className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">Loading assigned paper and examination roster…</div>;
  }
  if (queryError) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <h1 className="font-semibold">Unable to open this paper</h1>
        <p className="mt-1">{assessmentErrorMessage(queryError)}</p>
        <p className="mt-2 text-xs">The backend checks exact paper assignment access. Ask your administrator to verify the shared paper link and your current assignment.</p>
        <button type="button" onClick={() => { examinationQuery.refetch(); paperQuery.refetch(); rosterQuery.refetch(); statusQuery.refetch(); }} className="mt-3 rounded-lg border border-red-300 px-3 py-2 font-semibold hover:bg-red-100">Retry</button>
      </div>
    );
  }
  if (!paper || !Number.isFinite(maximumMarks) || maximumMarks <= 0) {
    return <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">This paper is not present in the configured papers returned for this assigned class and subject.</div>;
  }

  const errorFor = (draft) => {
    const result = parsedDraft(draft, maximumMarks);
    return result.success
      ? {}
      : result.error.issues.reduce((errors, issue) => {
        errors[issue.path[0]] = issue.message;
        return errors;
      }, {});
  };

  const saveOne = (row) => {
    const draft = drafts[row.learner_id] ?? draftFromRecord(row);
    const result = parsedDraft(draft, maximumMarks);
    if (!result.success) return;
    setActionError("");
    saveSingle.mutate({ learnerId: row.learner_id, body: result.data });
  };

  const saveAll = () => {
    if (entries.length !== dirtyCount || hasInvalidDraft || dirtyCount === 0) return;
    setActionError("");
    saveBatch.mutate({
      entries,
      learnerIds: entries.map((entry) => entry.learner_id),
    });
  };

  const handleMarksEnter = (event, index) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    markInputs.current.slice(index + 1).find(input => input && !input.disabled)?.focus();
  };

  return (
    <div className="exam-workspace mx-auto w-full max-w-7xl space-y-5 pb-48 sm:pb-28">
      <PageHeader
        title="Paper assessment"
        description="Enter awarded marks and assessment outcomes for the official examination roster."
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{exam?.title ?? "Examination"}</p>
            <h1 className="mt-1 break-words text-xl font-bold text-slate-950">{paper.title}</h1>
            <p className="mt-2 text-sm text-slate-700">{className} · {subjectName} · {paper.paper_code}</p>
            <p className="mt-1 text-xs text-slate-500">Paper ID: {paper.id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-600">Maximum marks</p>
              <p className="mt-0.5 text-2xl font-bold text-slate-950">{maximumMarks}</p>
            </div>
            <span className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-inset ${paperStatusClasses(statusValue)}`}>{paperStatusLabel(statusValue)}</span>
          </div>
        </div>
        {statusValue === "REOPENED" ? (
          <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            This paper was reopened by an administrator. Existing assessment values and audit history are retained. Reason: {status?.reopen_reason || "Not provided"}
          </p>
        ) : null}
      </section>

      <section aria-label="Submission progress" className="exam-summary">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Roster learners</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">{totalRoster}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Resolved assessments</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{resolvedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Unresolved (missing + incomplete)</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{unresolvedCount}</p>
        </div>
      </section>

      {totalRoster > 0 && <progress className="exam-progress" aria-label="Resolved assessments" max={totalRoster} value={resolvedCount} />}
      {status?.is_complete ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">The backend reports this paper as complete. Submission is still subject to backend validation.</p>
      ) : null}
      {statusValue === "SUBMITTED" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">Submitted on {formatAssessmentDate(status.submitted_at)}. Teacher editing is locked until an administrator reopens this paper.</p>
      ) : null}
      {actionError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError}</p> : null}
      {successMessage ? <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><Check size={16} aria-hidden="true" />{successMessage}</p> : null}

      {roster.some((row) => row.fee_cleared === false) && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          You can save cleared learners individually. All learners must clear fees before submission.{" "}
          <button type="button" className="font-semibold underline" onClick={() => rosterQuery.refetch()}>Refresh clearance</button>
        </div>
      )}
      <section aria-label="Learner assessments" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Examination roster</h2>
            <p className="mt-1 text-sm text-slate-600">Press Enter in a marks field to jump to the next editable mark. Use Tab to move between fields.</p>
            {dirtyCount >= 500 ? <p className="mt-1 text-sm text-amber-800">The backend accepts at most 500 entries per atomic batch. Save the current drafts before editing another learner.</p> : null}
          </div>
          {rosterMeta?.total_pages > 1 ? <p className="text-xs text-slate-500">Page {rosterMeta.page} of {rosterMeta.total_pages}</p> : null}
        </div>

        {roster.length > 0 && <RosterFinder key={page} roster={roster} onJump={(row) => {
          const input = markInputs.current[roster.indexOf(row)];
          const target = input && !input.disabled ? input : document.getElementById("entry-" + row.learner_id);
          target?.focus();
          target?.scrollIntoView?.({ block: "center" });
        }} />}
        {roster.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
            <h3 className="font-semibold text-slate-900">No learners on this examination roster</h3>
            <p className="mt-1 text-sm text-slate-600">Ask an administrator to review roster setup; learner membership is not changed from this page.</p>
          </div>
        ) : roster.map((row, index) => {
          const draft = drafts[row.learner_id] ?? draftFromRecord(row);
          const errors = errorFor(draft);
          const isDirty = Boolean(drafts[row.learner_id]);
          const pending = row.fee_cleared === false;
          const batchLimitReached = dirtyCount >= 500 && !isDirty;
          const outcome = draft.assessment_outcome;
          return (
            <article key={row.learner_id} id={"entry-" + row.learner_id} tabIndex={-1}
              data-entry={pending ? "locked" : isDirty ? "draft" : row.assessment_outcome ? "saved" : "empty"}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
                <div className="flex min-w-0 items-start gap-3 xl:w-64 xl:shrink-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-800">{(rosterMeta?.page - 1) * PAGE_SIZE + index + 1}</span>
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold text-slate-950">{row.first_name} {row.last_name}</h3>
                    <p className="mt-0.5 text-sm font-medium text-slate-700">Admission: {row.admission_number}</p>
                    {pending && <p className="mt-2 text-sm font-semibold text-amber-800">Fee clearance pending</p>}
                    {pending && isDirty && <button type="button" className="text-sm underline" onClick={() => setDrafts((previous) => {
                      const next = { ...previous };
                      delete next[row.learner_id];
                      return next;
                    })}>Discard unsaved changes</button>}
                    <p className={`mt-2 text-xs font-semibold ${isDirty ? "text-amber-700" : row.assessment_outcome ? "text-emerald-700" : "text-slate-500"}`}>
                      {isDirty ? "Unsaved changes" : row.assessment_outcome ? "Saved draft" : "Not entered"}
                    </p>
                  </div>
                </div>

                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium text-slate-700">
                    Assessment outcome
                    <select
                      aria-label={`Assessment outcome for ${row.admission_number}`}
                      value={outcome}
                      disabled={!canEdit || pending || saving || batchLimitReached}
                      onChange={(event) => updateDraft(row, "assessment_outcome", event.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
                    >
                      {assessmentOutcomes.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
                    </select>
                  </label>

                  {outcome === "NOT_ASSESSED" ? (
                    <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                      No mark is recorded. This outcome represents an exemption or an assessment not conducted, not an ordinary absence. No substitute mark is calculated here.
                    </div>
                  ) : (
                    <label className="text-sm font-medium text-slate-700">
                      {outcome === "ABSENT" ? "Earned marks (absent)" : outcome === "INCOMPLETE" ? "Partial marks (optional)" : "Marks awarded"}
                      <input
                        ref={(element) => { markInputs.current[index] = element; }}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={maximumMarks}
                        step="any"
                        aria-label={`Marks for ${row.admission_number}`}
                        value={outcome === "ABSENT" ? "0" : draft.marks_obtained}
                        readOnly={outcome === "ABSENT"}
                        disabled={!canEdit || pending || saving || batchLimitReached || outcome === "ABSENT"}
                        onChange={(event) => updateDraft(row, "marks_obtained", event.target.value)}
                        onKeyDown={(event) => handleMarksEnter(event, index)}
                        className={`mt-1.5 min-h-11 w-full rounded-lg border px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100 ${errors.marks_obtained ? "border-red-400" : "border-slate-300"}`}
                      />
                      <span className="mt-1 block text-xs text-slate-500">{outcome === "ABSENT" ? "ABSENT is always stored as zero earned marks." : `Maximum ${maximumMarks} marks.`}</span>
                      {outcome === "ASSESSED" && draft.marks_obtained !== "" && !errors.marks_obtained && (
                        <span className="block text-xs font-semibold text-teal-800">
                          Paper percentage preview {Number((100 * Number(draft.marks_obtained) / maximumMarks).toFixed(2))}%
                        </span>
                      )}
                      {errors.marks_obtained ? <span className="mt-1 block text-xs text-red-700">{errors.marks_obtained}</span> : null}
                    </label>
                  )}

                  {["NOT_ASSESSED", "INCOMPLETE"].includes(outcome) ? (
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                      {outcome === "NOT_ASSESSED" ? "Exemption / not-assessed reason" : "Why is this assessment incomplete?"}
                      <textarea
                        aria-label={`Reason for ${row.admission_number}`}
                        value={draft.reason}
                        maxLength={1000}
                        rows={2}
                        disabled={!canEdit || pending || saving || batchLimitReached}
                        onChange={(event) => updateDraft(row, "reason", event.target.value)}
                        className={`mt-1.5 w-full rounded-lg border p-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100 ${errors.reason ? "border-red-400" : "border-slate-300"}`}
                      />
                      {errors.reason ? <span className="mt-1 block text-xs text-red-700">{errors.reason}</span> : null}
                      {outcome === "INCOMPLETE" ? <span className="mt-1 block text-xs text-amber-800">This outcome is unresolved and prevents paper submission until corrected.</span> : null}
                    </label>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 xl:flex-col">
                  <button type="button" onClick={() => setHistoryLearner(row)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <Clock3 size={15} aria-hidden="true" /> History
                  </button>
                  {canEdit && !pending ? (
                    <button
                      type="button"
                      onClick={() => saveOne(row)}
                      disabled={!isDirty || Boolean(Object.keys(errors).length) || saving}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Save size={15} aria-hidden="true" /> Save learner
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {rosterMeta?.total_pages > 1 ? (
        <nav aria-label="Roster pages" className="flex items-center justify-between rounded-xl bg-white p-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40">Previous</button>
          <span className="text-sm text-slate-600">{page} / {rosterMeta.total_pages}</span>
          <button type="button" disabled={page >= rosterMeta.total_pages} onClick={() => setPage((current) => current + 1)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40">Next</button>
        </nav>
      ) : null}

      {canEdit ? (
        <div className="fixed inset-x-0 bottom-[var(--tab-height,0px)] z-20 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-700" aria-live="polite">
              {dirtyCount > 0 ? `${dirtyCount} unsaved learner change${dirtyCount === 1 ? "" : "s"}` : "All current changes are saved."}
              {saving ? " · Saving…" : ""}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" onClick={saveAll} disabled={dirtyCount === 0 || hasInvalidDraft || saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
                <Save size={16} aria-hidden="true" /> Save all drafts{dirtyCount ? ` (${dirtyCount})` : ""}
              </button>
              <button type="button" onClick={() => { setActionError(""); setShowSubmitConfirmation(true); }} disabled={dirtyCount > 0 || saving || roster.some((row) => row.fee_cleared === false) || totalRoster === 0 || statusValue === "SUBMITTED"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40">
                <Send size={16} aria-hidden="true" /> Submit paper
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showSubmitConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="submit-paper-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="submit-paper-title" className="text-lg font-semibold text-slate-950">Submit paper assessments?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">The backend will validate all roster entries before submission. Successful submission locks ordinary teacher editing; an administrator must reopen the paper before further changes.</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-center">
              <div><dt className="text-xs text-slate-500">Roster</dt><dd className="mt-1 font-bold text-slate-950">{totalRoster}</dd></div>
              <div><dt className="text-xs text-slate-500">Resolved</dt><dd className="mt-1 font-bold text-emerald-700">{resolvedCount}</dd></div>
              <div><dt className="text-xs text-slate-500">Unresolved</dt><dd className="mt-1 font-bold text-amber-700">{unresolvedCount}</dd></div>
            </dl>
            {actionError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{actionError}</p> : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setShowSubmitConfirmation(false)} disabled={submit.isPending} className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Continue editing</button>
              <button type="button" onClick={() => submit.mutate()} disabled={submit.isPending} className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{submit.isPending ? "Submitting…" : "Confirm submission"}</button>
            </div>
          </section>
        </div>
      ) : null}

      {historyLearnerId ? (
        <AssessmentHistoryDialog
          learner={historyLearner}
          history={historyQuery.data}
          loading={historyQuery.isLoading}
          error={historyQuery.error}
          onClose={() => setHistoryLearner(null)}
        />
      ) : null}
    </div>
  );
}
