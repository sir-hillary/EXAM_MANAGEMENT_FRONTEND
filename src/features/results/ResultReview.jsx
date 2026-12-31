import ReadinessLink from "./ReadinessLink";
import { ChartColumn } from "lucide-react";
import "../examinations/examWorkspace.css";
import { useMemo, useRef, useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Copy,
  RotateCcw,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { examinationResultsApi as api } from "../../api/examinationResults.api";
import { examinationsApi } from "../../api/examinations.api.js";
import { useAuth } from "../../context/AuthContext";
import ManagementDirectory from "../academic/ManagementDirectory";
import Score from "./Score";
import { resultActions, resultStatus } from "./resultRules";

const ADMIN_ROLES = ["admin", "SCHOOL_ADMIN"];
const TEACHER_ROLES = ["teacher", "TEACHER"];

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function QueryNotice({ query }) {
  if (query.isLoading)
    return (
      <p className="text-sm text-slate-500" role="status">
        Loading…
      </p>
    );
  if (query.isError)
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
      >
        <p>{query.error.message || "Unable to load this data."}</p>
        <button
          type="button"
          className="mt-2 font-semibold underline"
          onClick={() => query.refetch()}
        >
          Try again
        </button>
      </div>
    );
  return null;
}

function Pager({ page, setPage, meta }) {
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <button
        type="button"
        className="btn-secondary"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        Previous
      </button>
      <span>
        Page {page}
        {meta ? ` of ${Math.max(meta.total_pages, 1)}` : ""}
      </span>
      <button
        type="button"
        className="btn-secondary"
        disabled={!meta || page >= meta.total_pages}
        onClick={() => setPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

function Picker({
  label,
  value,
  onChange,
  query,
  page,
  setPage,
  labelFor,
  valueFor = (row) => row.id,
  disabled,
}) {
  return (
    <div className="space-y-2">
      <label
        className="block text-xs font-semibold text-slate-700"
        htmlFor={label}
      >
        {label}
      </label>
      <select
        id={label}
        className="input-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || query.isLoading}
      >
        <option value="">Select {label.toLowerCase()}</option>
        {(query.data?.data ?? []).map((row) => (
          <option key={valueFor(row)} value={valueFor(row)}>
            {labelFor(row)}
          </option>
        ))}
      </select>
      {!disabled && <QueryNotice query={query} />}
      {!disabled && (
        <Pager page={page} setPage={setPage} meta={query.data?.meta} />
      )}
    </div>
  );
}

function PaperSources({ sources }) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        The API returned no paper-source breakdown for this version.
      </p>
    );
  }
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="paper-sources w-full min-w-[42rem] text-left text-xs">
        <thead className="text-slate-500">
          <tr>
            <th className="p-2">Subject / paper</th>
            <th className="p-2">Assessment</th>
            <th className="p-2">Marks</th>
            <th className="p-2">Paper submission</th>
            <th className="p-2">Assessment version</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source, index) => (
            <tr
              key={`${source.assessment_id ?? "missing"}-${source.paper_id ?? index}`}
              className="border-t border-slate-100 align-top"
            >
              <td data-label="Subject / paper" className="p-2">
                <span className="block">
                  Subject: {source.examination_subject_id ?? "—"}
                </span>
                <span className="block">
                  Paper: {source.paper_id ?? "Not configured"}
                </span>
              </td>
              <td data-label="Assessment" className="p-2">
                {source.assessment_outcome ?? "No assessment"}
                {source.reason && (
                  <span className="block text-slate-500">
                    Reason: {source.reason}
                  </span>
                )}
              </td>
              <td data-label="Marks" className="p-2">
                {source.marks_obtained == null
                  ? "—"
                  : `${source.marks_obtained} / ${source.configured_maximum_marks ?? source.maximum_marks_snapshot ?? "—"}`}
              </td>
              <td data-label="Paper submission" className="p-2">
                {source.paper_submission_status ?? "Not submitted"}
                <span className="block text-slate-500">
                  {source.assessment_submission_status ??
                    "Assessment not submitted"}
                </span>
                {source.submitted_at && (
                  <time className="block text-slate-500">
                    {formatTime(source.submitted_at)}
                  </time>
                )}
              </td>
              <td data-label="Assessment version" className="p-2">
                {source.assessment_version ?? "—"}
                {source.assessment_updated_at && (
                  <time className="block text-slate-500">
                    {formatTime(source.assessment_updated_at)}
                  </time>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CalculationSnapshot({ snapshot }) {
  if (!snapshot || typeof snapshot !== "object") {
    return (
      <p className="mt-3 text-sm text-slate-500">
        No calculation snapshot was returned.
      </p>
    );
  }
  return (
    <div className="mt-3 space-y-3">
      <dl className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
        <div>
          <dt className="font-semibold">Calculation status</dt>
          <dd>{snapshot.calculation_status ?? "—"}</dd>
        </div>
        <div>
          <dt className="font-semibold">Algorithm</dt>
          <dd>{snapshot.algorithm ?? "—"}</dd>
        </div>
        <div>
          <dt className="font-semibold">Marks earned</dt>
          <dd>{snapshot.earned_marks ?? "—"}</dd>
        </div>
        <div>
          <dt className="font-semibold">Maximum marks</dt>
          <dd>{snapshot.maximum_marks ?? "—"}</dd>
        </div>
        <div>
          <dt className="font-semibold">Percentage</dt>
          <dd>
            {snapshot.percentage == null ? "—" : `${snapshot.percentage}%`}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Learner ID</dt>
          <dd className="break-all">{snapshot.learner_id ?? "—"}</dd>
        </div>
      </dl>
      {Array.isArray(snapshot.blockers) && snapshot.blockers.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-amber-900">
            Blockers returned by the backend
          </h4>
          <ul className="mt-1 list-inside list-disc text-xs text-amber-800">
            {snapshot.blockers.map((blocker, index) => (
              <li
                key={`${blocker.code ?? "blocker"}-${blocker.paper_id ?? index}`}
              >
                {(blocker.code ?? "Blocker").replaceAll("_", " ")}
                {blocker.paper_id ? ` · Paper ${blocker.paper_id}` : ""}
                {blocker.examination_subject_id
                  ? ` · Subject ${blocker.examination_subject_id}`
                  : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      <PaperSources sources={snapshot.sources} />
    </div>
  );
}

function History({ exam, classId, record, readOnly, onClose }) {
  const [kind, setKind] = useState("history");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["result-review", "history", exam, classId, record, kind, page],
    queryFn: () => api.history(exam, classId, record, kind, page),
  });
  return (
    <section
      aria-labelledby="history-title"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="history-title" className="font-semibold text-slate-900">
            Result detail and history
          </h2>
          <p className="break-all text-xs text-slate-500">
            Result record: {record}
          </p>
        </div>
        <button type="button" onClick={onClose} className="btn-secondary">
          Close history
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setKind("history");
            setPage(1);
          }}
          aria-pressed={kind === "history"}
          className={kind === "history" ? "btn-primary" : "btn-secondary"}
        >
          Calculation versions
        </button>
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setKind("lifecycle");
              setPage(1);
            }}
            aria-pressed={kind === "lifecycle"}
            className={kind === "lifecycle" ? "btn-primary" : "btn-secondary"}
          >
            Lifecycle events
          </button>
        )}
      </div>
      <QueryNotice query={query} />
      {query.isSuccess && query.data.data.length === 0 && (
        <p className="text-sm text-slate-500">No history yet.</p>
      )}
      <ol className="space-y-3">
        {query.data?.data.map((entry, index) => (
          <li
            key={entry.sequence_id ?? entry.version_number ?? index}
            className="rounded-xl border border-slate-200 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {kind === "history"
                    ? `Calculation version ${entry.version_number}`
                    : `${entry.action ?? "Lifecycle event"} · version ${entry.version_number}`}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {kind === "history" ? "Recorded" : "Occurred"}:{" "}
                  {formatTime(entry.recorded_at ?? entry.occurred_at)}
                  {entry.recorded_by && ` · Actor ID: ${entry.recorded_by}`}
                  {entry.actor_id && ` · Actor ID: ${entry.actor_id}`}
                </p>
              </div>
              {entry.action && (
                <span className="badge bg-blue-50 text-blue-800">
                  {entry.action}
                </span>
              )}
            </div>
            {entry.reason && (
              <p className="mt-2 text-sm text-slate-700">
                Reason: {entry.reason}
              </p>
            )}
            <CalculationSnapshot snapshot={entry.snapshot} />
          </li>
        ))}
      </ol>
      <Pager page={page} setPage={setPage} meta={query.data?.meta} />
    </section>
  );
}

function ActionDialog({
  action,
  exam,
  classId,
  record,
  version,
  pending,
  error,
  onCancel,
  onConfirm,
}) {
  const ref = useRef(null);
  const [reason, setReason] = useState("");
  const lifecycle = useQuery({
    queryKey: ["result-review", "submit-preflight", exam, classId, record],
    queryFn: () => api.history(exam, classId, record, "lifecycle", 1),
    enabled: action === "submit" && !!record,
  });
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const explanation = {
    "calculate subjects":
      "This creates backend calculation versions for every configured subject and roster learner in the selected class. Incomplete inputs remain provisional.",
    "calculate overall":
      "This creates backend overall-result versions for every roster learner in the selected class. The backend uses underlying paper marks, not rounded subject percentages.",
    "recalculate overall":
      "This creates a new immutable overall-result version for the selected learner using the backend's current paper inputs.",
    "recalculate subject":
      "This creates a new immutable calculation version for the selected learner and subject. Marks must be corrected in the paper-assessment workflow, not here.",
    submit:
      "This submits the current complete, non-stale result version for administrator approval. It does not submit paper assessments.",
    approve:
      "This approves the submitted result version. The backend rechecks that it is complete and current.",
    publish:
      "This publishes this result for the selected examination class, making it visible to authorized learners and guardians.",
    reopen:
      "Reopening withdraws portal access, returns this result to draft, and preserves prior versions. Correct the paper through the assessment workflow, then recalculate and submit for fresh approval.",
  }[action];
  const latestEvent = lifecycle.data?.data?.[0];
  const needsFreshCalculation =
    action === "submit" &&
    latestEvent?.action === "REOPENED" &&
    Number(latestEvent.version_number) === Number(version);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      aria-labelledby="result-action-title"
      className="m-auto w-[min(95vw,32rem)] rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/50"
    >
      <form
        className="space-y-4 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(reason.trim());
        }}
      >
        <h2
          id="result-action-title"
          className="text-lg font-semibold text-slate-900"
        >
          {action === "reopen"
            ? "Reopen result for correction?"
            : `Confirm ${action}`}
        </h2>
        <p className="text-sm leading-6 text-slate-600">{explanation}</p>
        {action === "submit" && lifecycle.isLoading && (
          <p className="text-sm text-slate-600" role="status">
            Checking the latest lifecycle event…
          </p>
        )}
        {action === "submit" && lifecycle.isError && (
          <p className="text-sm text-red-700" role="alert">
            {lifecycle.error.message ||
              "Unable to verify the result lifecycle."}{" "}
            Retry by closing and reopening this action.
          </p>
        )}
        {needsFreshCalculation && (
          <p
            className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
            role="alert"
          >
            This version was reopened for correction. Recalculate it before
            submitting for approval.
          </p>
        )}
        {action === "reopen" && (
          <div>
            <label
              htmlFor="correction-reason"
              className="mb-1 block text-sm font-medium"
            >
              Reason for correction
            </label>
            <textarea
              id="correction-reason"
              className="input-field min-h-24"
              maxLength={1000}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={
              pending ||
              (action === "reopen" && !reason.trim()) ||
              (action === "submit" &&
                (lifecycle.isLoading ||
                  lifecycle.isError ||
                  needsFreshCalculation))
            }
          >
            {pending ? "Saving…" : "Confirm"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

async function loadRosterDirectory(examinationId, classId) {
  const learners = [];
  let page = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const response = await examinationsApi.rosters(examinationId, classId, {
      page,
      limit: 100,
    });
    learners.push(...(response.data ?? []));
    hasNextPage = page < (response.meta?.total_pages ?? 1);
    page += 1;
  }
  return new Map(learners.map((learner) => [learner.learner_id, learner]));
}

export default function ResultReview() {
  const layout = useState(true);
  const queryClient = useQueryClient();
  const { role, roles = [] } = useAuth();
  const [searchParams] = useSearchParams();
  const roleSet = roles.length > 0 ? roles : role ? [role] : [];
  const isAdmin = roleSet.some((value) => ADMIN_ROLES.includes(value));
  const isTeacher =
    !isAdmin && roleSet.some((value) => TEACHER_ROLES.includes(value));
  const [exam, setExam] = useState(searchParams.get("examinationId") ?? "");
  const [classId, setClassId] = useState(searchParams.get("classId") ?? "");
  const [subject, setSubject] = useState(searchParams.get("subjectId") ?? "");
  const [examPage, setExamPage] = useState(1);
  const [classPage, setClassPage] = useState(1);
  const [subjectPage, setSubjectPage] = useState(1);
  const [resultPage, setResultPage] = useState(1);
  const [view, setView] = useState(isTeacher ? "subject" : "overall");
  const [selected, setSelected] = useState(null);
  const [historyRecord, setHistoryRecord] = useState(null);
  const [message, setMessage] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const exams = useQuery({
    queryKey: ["result-review", "exams", examPage],
    queryFn: () => examinationsApi.list({ page: examPage, limit: 20, workflow: "CLASS" }),
    enabled: isAdmin,
  });
  const classes = useQuery({
    queryKey: ["result-review", "classes", exam, classPage],
    queryFn: () =>
      examinationsApi.classes(exam, { page: classPage, limit: 20 }),
    enabled: isAdmin && !!exam,
  });
  const subjects = useQuery({
    queryKey: ["result-review", "subjects", exam, classId, subjectPage],
    queryFn: () =>
      examinationsApi.subjects(exam, classId, { page: subjectPage, limit: 20 }),
    enabled: isAdmin && !!exam && !!classId,
  });
  const roster = useQuery({
    queryKey: ["result-review", "roster", exam, classId],
    queryFn: () => loadRosterDirectory(exam, classId),
    enabled: isAdmin && !!exam && !!classId,
  });
  const readiness = useQuery({
    queryKey: ["result-review", "readiness", exam, classId],
    queryFn: () => api.readiness(exam, classId),
    enabled: isAdmin && !!exam && !!classId,
  });
  const results = useQuery({
    queryKey: [
      "result-review",
      "results",
      exam,
      classId,
      view,
      subject,
      resultPage,
    ],
    queryFn: () =>
      view === "overall"
        ? api.overallResults(exam, classId, resultPage)
        : api.subjectResults(exam, classId, subject, resultPage),
    enabled: !!exam && !!classId && (view === "overall" ? isAdmin : !!subject),
  });
  const mutation = useMutation({
    mutationFn: async ({ action, record, learner, reason }) => {
      if (action === "calculate subjects")
        return api.calculateSubjects(exam, classId);
      if (action === "calculate overall")
        return api.calculateOverall(exam, classId);
      if (action === "recalculate overall")
        return api.calculateOverallLearner(exam, classId, learner);
      if (action === "recalculate subject")
        return api.calculateSubject(exam, classId, subject, learner);
      return api.transition(exam, classId, record, action, reason);
    },
    onSuccess: async (_data, variables) => {
      setSelected(null);
      setMessage(
        variables.action === "publish"
          ? "The backend confirmed publication for this result."
          : variables.action === "reopen"
            ? "The result was reopened. Publication is withdrawn; a fresh calculation and approval are required."
            : "The operation completed. Result data has been refreshed.",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["result-review"] }),
        queryClient.invalidateQueries({
          queryKey: ["learner-portal", "published"],
        }),
      ]);
    },
  });
  const rows = results.data?.data ?? [];
  const learnerLabel = (learnerId) => {
    const learner = roster.data?.get(learnerId);
    if (!learner) return learnerId;
    const name = [learner.first_name, learner.last_name]
      .filter(Boolean)
      .join(" ");
    return (
      [name, learner.admission_number].filter(Boolean).join(" · ") || learnerId
    );
  };
  const subjectLabel = (subjectId) => {
    const row = subjects.data?.data?.find((item) => item.id === subjectId);
    return row ? `${row.subject_code} · ${row.subject_name}` : subjectId;
  };
  const columns = [
    {
      key: "learner_id",
      header: "Learner",
      render: (row) => (
        <span title={row.learner_id}>{learnerLabel(row.learner_id)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className="badge bg-slate-100 text-slate-800">
          {resultStatus(row)}
        </span>
      ),
    },
    {
      key: "earned_marks",
      header: "Marks earned / maximum",
      render: (row) =>
        row.earned_marks == null
          ? "—"
          : `${row.earned_marks} / ${row.maximum_marks}`,
    },
    {
      key: "percentage",
      header: "Percentage",
      render: (row) => <Score value={row.percentage} />,
    },
    {
      key: "version_number",
      header: "Version",
      render: (row) =>
        row.version_number == null ? "—" : `Version ${row.version_number}`,
    },
    {
      key: "calculated_at",
      header: "Calculated",
      render: (row) => formatTime(row.calculated_at),
    },
  ];
  const teacherReviewUrl = useMemo(() => {
    if (!exam || !classId || !subject || typeof window === "undefined")
      return "";
    const params = new URLSearchParams({
      examinationId: exam,
      classId,
      subjectId: subject,
    });
    return `${window.location.origin}/result-review?${params}`;
  }, [exam, classId, subject]);

  const chooseAction = (
    action,
    record = null,
    learner = null,
    version = null,
  ) => {
    mutation.reset();
    setMessage("");
    setSelected({ action, record, learner, version });
  };
  const copyTeacherLink = async () => {
    try {
      await navigator.clipboard.writeText(teacherReviewUrl);
      setShareMessage("Assigned-subject read-only link copied.");
    } catch {
      setShareMessage(
        `Copy unavailable. Share this link manually: ${teacherReviewUrl}`,
      );
    }
  };

  return (
    <div className="exam-workspace mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-teal-700">
            Examination management
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1F38]">
            {isTeacher ? "Assigned subject results" : "Result review"}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            {isTeacher
              ? "Read-only subject results. The backend checks your active class-subject assignment for every request."
              : "Review backend calculations and manage each result version independently within the selected examination class."}
          </p>
        </div>
        {isAdmin && <Link className="btn-primary" to="/division-results">Division results</Link>}
        {isAdmin && <Link className="btn-secondary" to="/term-results">Term results</Link>}
        <ClipboardList
          aria-hidden="true"
          className="hidden text-blue-700 sm:block"
          size={28}
        />
      </header>

      {isAdmin ? (
        <section
          aria-label="Select examination scope"
          className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3"
        >
          <Picker
            label="Examination"
            value={exam}
            page={examPage}
            setPage={(page) => {
              setExamPage(page);
              setExam("");
              setClassId("");
              setSubject("");
              setClassPage(1);
              setSubjectPage(1);
              setResultPage(1);
              setHistoryRecord(null);
            }}
            query={exams}
            labelFor={(row) => row.title}
            onChange={(value) => {
              setExam(value);
              setClassId("");
              setSubject("");
              setClassPage(1);
              setSubjectPage(1);
              setResultPage(1);
              setHistoryRecord(null);
            }}
          />
          <Picker
            label="Class"
            value={classId}
            page={classPage}
            setPage={(page) => {
              setClassPage(page);
              setClassId("");
              setSubject("");
              setSubjectPage(1);
              setResultPage(1);
              setHistoryRecord(null);
            }}
            query={classes}
            disabled={!exam}
            valueFor={(row) => row.class_id}
            labelFor={(row) => row.class_name}
            onChange={(value) => {
              setClassId(value);
              setSubject("");
              setSubjectPage(1);
              setResultPage(1);
              setHistoryRecord(null);
            }}
          />
          <Picker
            label="Subject"
            value={subject}
            page={subjectPage}
            setPage={(page) => {
              setSubjectPage(page);
              setSubject("");
              setResultPage(1);
              setHistoryRecord(null);
            }}
            query={subjects}
            disabled={!classId}
            labelFor={(row) => `${row.subject_code} · ${row.subject_name}`}
            onChange={(value) => {
              setSubject(value);
              setResultPage(1);
              setHistoryRecord(null);
            }}
          />
        </section>
      ) : isTeacher ? (
        <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
          <h2 className="font-semibold">Assigned-subject scope</h2>
          {exam && classId && subject ? (
            <p className="mt-1 break-all">
              Examination: {exam} · Class: {classId} · Subject: {subject}
            </p>
          ) : (
            <p className="mt-1">
              Open the examination, class, and subject link shared by your
              administrator. The backend does not expose a teacher assignment or
              results directory.
            </p>
          )}
        </section>
      ) : null}

      {isAdmin && exam && classId && <ReadinessLink key={exam+classId} exam={exam} classId={classId} />}
      {isAdmin && exam && classId && subject && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="font-semibold text-slate-900">
              Teacher review link
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Read-only and scoped to this subject. The backend still enforces
              the teacher’s active assignment.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={copyTeacherLink}
          >
            <Copy size={15} /> Copy link
          </button>
          {shareMessage && (
            <p
              className="w-full break-all text-xs text-slate-700"
              role="status"
            >
              {shareMessage}
            </p>
          )}
        </section>
      )}

      {!exam || !classId || (isTeacher && !subject) ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
          {isTeacher
            ? "A complete administrator-shared examination, class, and subject link is required to review assigned results."
            : "Select an examination and participating class to review results."}
        </p>
      ) : (
        <>
          {isAdmin && (
            <section
              aria-labelledby="readiness-title"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="readiness-title"
                    className="font-semibold text-slate-900"
                  >
                    Calculation readiness
                  </h2>
                  <p className="mt-1 max-w-3xl text-sm text-slate-600">
                    Paper assessment submission, result calculation, result
                    submission, approval, and publication are separate steps.
                    Readiness and eligibility come from the backend.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={mutation.isPending}
                    onClick={() => chooseAction("calculate subjects")}
                  >
                    Calculate subjects
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={mutation.isPending}
                    onClick={() => chooseAction("calculate overall")}
                  >
                    Calculate overall
                  </button>
                </div>
              </div>
              <div className="mt-4">
                <QueryNotice query={readiness} />
                {roster.isError && <QueryNotice query={roster} />}
                {readiness.data?.data.length === 0 && (
                  <p className="text-sm text-slate-500">
                    No readiness data available.
                  </p>
                )}
                <ul className="max-h-[34rem] space-y-2 overflow-y-auto">
                  {readiness.data?.data.map((item, index) => {
                    const blockers = item.blockers ?? [];
                    const current = item.result;
                    const status = current
                      ? resultStatus(current)
                      : item.calculation_status === "COMPLETE"
                        ? "Inputs complete · not calculated"
                        : (
                            item.calculation_status ??
                            item.code ??
                            "Not ready"
                          ).replaceAll("_", " ");
                    return (
                      <li
                        key={`${item.learner_id ?? "scope"}-${item.examination_subject_id ?? "overall"}-${index}`}
                        className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-700"
                      >
                        <div className="flex items-start gap-2">
                          {blockers.length > 0 || item.code ? (
                            <AlertCircle
                              size={16}
                              className="mt-0.5 shrink-0 text-amber-700"
                            />
                          ) : (
                            <CheckCircle2
                              size={16}
                              className="mt-0.5 shrink-0 text-teal-700"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p>
                              <span className="font-medium">
                                {item.learner_id
                                  ? learnerLabel(item.learner_id)
                                  : "Class configuration"}
                              </span>
                              {" · "}
                              {item.examination_subject_id
                                ? subjectLabel(item.examination_subject_id)
                                : "Overall"}
                              {" · "}
                              <span className="font-semibold">{status}</span>
                              {current?.version_number
                                ? ` · Version ${current.version_number}`
                                : ""}
                              {current?.lifecycle_status
                                ? ` · ${current.lifecycle_status}`
                                : ""}
                            </p>
                            {item.code && (
                              <p className="mt-1 text-xs text-amber-800">
                                {item.code.replaceAll("_", " ")}
                              </p>
                            )}
                            {blockers.length > 0 && (
                              <ul className="mt-1 list-inside list-disc text-xs text-amber-800">
                                {blockers.map((blocker, blockerIndex) => (
                                  <li
                                    key={`${blocker.code}-${blocker.paper_id ?? blockerIndex}`}
                                  >
                                    {blocker.code.replaceAll("_", " ")}
                                    {blocker.paper_id
                                      ? ` · Paper ${blocker.paper_id}`
                                      : ""}
                                    {blocker.examination_subject_id
                                      ? ` · Subject ${blocker.examination_subject_id}`
                                      : ""}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {Array.isArray(item.sources) &&
                              item.sources.length > 0 && (
                                <details className="mt-2">
                                  <summary className="cursor-pointer text-xs font-medium text-blue-800">
                                    Paper inputs returned by backend (
                                    {item.sources.length})
                                  </summary>
                                  <PaperSources sources={item.sources} />
                                </details>
                              )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}

          <section
            aria-labelledby="results-title"
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="results-title" className="font-semibold text-slate-900">
                  {isTeacher
                    ? "Assigned subject results"
                    : "Calculated results"}
                </h2>
                {isAdmin && (
                  <p className="mt-1 text-xs text-slate-600">
                    Each submit, approval, publication, and reopening action
                    applies to one result record in the selected class; no
                    class-wide publication endpoint exists.
                  </p>
                )}
              </div>
              {isAdmin && (
                <div className="flex gap-2">
                  {["overall", "subject"].map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={view === item}
                      onClick={() => {
                        setView(item);
                        setResultPage(1);
                        setHistoryRecord(null);
                      }}
                      className={
                        view === item ? "btn-primary" : "btn-secondary"
                      }
                    >
                      {item === "overall" ? "Overall" : "Subject"}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {message && (
              <p
                role="status"
                className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800"
              >
                {message}
              </p>
            )}
            {isAdmin && <QueryNotice query={roster} />}
            <QueryNotice query={results} />
            {results.isSuccess && (
              <ManagementDirectory layout={layout} primary="learner_id" icon={ChartColumn} meta={results.data?.meta}
                columns={columns}
                data={rows}
                keyField="result_record_id"
                emptyMessage="No calculated results for this scope."
                actions={(row) => (
                  <div className="flex flex-wrap justify-end gap-1">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setHistoryRecord(row.result_record_id)}
                    >
                      Details &amp; history
                    </button>
                    {isAdmin &&
                      view === "subject" &&
                      row.lifecycle_status === "DRAFT" && (
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={mutation.isPending}
                          onClick={() =>
                            chooseAction(
                              "recalculate subject",
                              row.result_record_id,
                              row.learner_id,
                            )
                          }
                        >
                          <RotateCcw size={14} /> Recalculate
                        </button>
                      )}
                    {isAdmin &&
                      view === "overall" &&
                      row.lifecycle_status === "DRAFT" && (
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={mutation.isPending}
                          onClick={() =>
                            chooseAction(
                              "recalculate overall",
                              row.result_record_id,
                              row.learner_id,
                            )
                          }
                        >
                          <RotateCcw size={14} /> Recalculate
                        </button>
                      )}
                    {isAdmin &&
                      resultActions(row).map((action) => (
                        <button
                          key={action}
                          type="button"
                          className="btn-secondary capitalize"
                          disabled={mutation.isPending}
                          onClick={() =>
                            chooseAction(
                              action,
                              row.result_record_id,
                              null,
                              row.version_number,
                            )
                          }
                        >
                          {action}
                        </button>
                      ))}
                  </div>
                )}
              />
            )}
            <Pager
              page={resultPage}
              setPage={setResultPage}
              meta={results.data?.meta}
            />
          </section>

          {historyRecord && (
            <History
              exam={exam}
              classId={classId}
              record={historyRecord}
              readOnly={isTeacher}
              onClose={() => setHistoryRecord(null)}
            />
          )}
        </>
      )}
      {selected && (
        <ActionDialog
          key={`${selected.action}-${selected.record}`}
          action={selected.action}
          exam={exam}
          classId={classId}
          record={selected.record}
          version={selected.version}
          pending={mutation.isPending}
          error={mutation.error}
          onCancel={() => {
            setSelected(null);
            mutation.reset();
          }}
          onConfirm={(reason) => mutation.mutate({ ...selected, reason })}
        />
      )}
    </div>
  );
}
