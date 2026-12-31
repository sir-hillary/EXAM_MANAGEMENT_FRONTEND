import SchoolCalendar from "./SchoolCalendar";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { CalendarClock, Eye } from "lucide-react";
import { schedulingApi } from "../../api/scheduling.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import { useAuth } from "../../context/AuthContext";
import Dialog from "../../components/ui/Dialog.jsx";
import StatusBadge from "../../components/ui/StatusBadge.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import {
  fetchAllPages, formatDurationMinutes, formatSessionTimestamp, labelOrId,
} from "./schedulingUtils.js";

const PAGE_SIZE = 20;
const STATUS_OPTIONS = ["", "DRAFT", "PUBLISHED", "REOPENED"];

function LoadError({ query }) {
  if (!query.isError) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <span>{query.error?.message || "Unable to load data."}</span>{" "}
      <button type="button" className="font-semibold underline" onClick={() => query.refetch()}>
        Retry
      </button>
    </div>
  );
}

const ROSTER_LABELS = {
  SNAPSHOT: "Published roster snapshot",
  EXAMINATION_ROSTER: "Current examination roster (not yet represented by a published snapshot)",
};

/**
 * Session payloads carry IDs only. Examination and class labels are
 * resolved with two bounded, cached, fully-paginated lookups (100 rows
 * per request, capped pages): discoverable classes for both roles, and
 * the examinations list for admins only (the examinations API does not
 * authorize teachers, so teacher labels for examinations fall back to
 * short IDs). Subject/paper titles cannot be resolved reliably: session
 * records carry no subject ID, and paper titles exist only behind
 * per-class/per-subject nested endpoints — scanning them would be an
 * uncontrolled N+1, so papers keep short-ID fallbacks. Anything
 * unresolved falls back to a short ID — never per-row fetches, and a
 * failed lookup only degrades labels, never the sessions themselves.
 */
function useSessionLabels() {
  const { role, roles = [] } = useAuth();
  const isAdmin = roles.some((v) => ["admin", "SCHOOL_ADMIN"].includes(v)) || role === "admin" || role === "SCHOOL_ADMIN";

  const classesQuery = useQuery({
    queryKey: ["scheduling", "classes", "labels"],
    queryFn: () => fetchAllPages((params) => schedulingApi.classes(params)),
  });
  const examinationsQuery = useQuery({
    queryKey: ["scheduling", "examination-labels"],
    queryFn: () => fetchAllPages((params) => examinationsApi.list(params)),
    enabled: isAdmin,
  });

  return useMemo(() => {
    const classes = classesQuery.data?.rows ?? [];
    const examinations = examinationsQuery.data?.rows ?? [];
    const classNames = new Map(classes.map((k) => [k.id, k.name]));
    const examinationNames = new Map(examinations.map((e) => [e.id, e.title]));
    return {
      isAdmin,
      classes,
      examinations,
      // Also surface lookup failures (not just the page cap): labels fall
      // back to IDs, but never silently.
      labelsIncomplete: classesQuery.data?.complete === false || examinationsQuery.data?.complete === false
        || classesQuery.isError || examinationsQuery.isError,
      classLabel: (id) => labelOrId(classNames.get(id), id),
      examinationLabel: (id) => labelOrId(examinationNames.get(id), id),
    };
  }, [classesQuery.data, classesQuery.isError, examinationsQuery.data, examinationsQuery.isError, isAdmin]);
}

function SessionDetailDialog({ sessionId, labels, onClose }) {
  const detailQuery = useQuery({
    queryKey: ["scheduling", "session", sessionId],
    queryFn: () => schedulingApi.session(sessionId),
    enabled: Boolean(sessionId),
  });
  const session = detailQuery.data;
  const invigilators = Array.isArray(session?.invigilators) ? session.invigilators : [];
  const learners = Array.isArray(session?.learners) ? session.learners : [];
  const rosterLabel = ROSTER_LABELS[session?.roster_source] || "Learner roster";

  return (
    <Dialog title="Examination session" onClose={onClose} width="xl"
        headerAction={<button type="button" className="btn-secondary min-h-11" onClick={onClose}>Close</button>}>
      {detailQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading session…</p>}
      <LoadError query={detailQuery} />
      {detailQuery.isSuccess && session && (
        <div className="space-y-5">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p><span className="font-medium text-slate-500">Examination: </span>{labels.examinationLabel(session.examination_id)}</p>
            <p><span className="font-medium text-slate-500">Class: </span>{labels.classLabel(session.class_id)}</p>
            <p><span className="font-medium text-slate-500">Paper: </span>{labelOrId(null, session.paper_id)}</p>
            <p className="flex items-center gap-2">
              <span className="font-medium text-slate-500">Status:</span> <StatusBadge status={session.status} />
            </p>
            <p><span className="font-medium text-slate-500">Starts: </span>{formatSessionTimestamp(session.starts_at)}</p>
            <p><span className="font-medium text-slate-500">Ends (server-computed): </span>{formatSessionTimestamp(session.ends_at)}</p>
            <p><span className="font-medium text-slate-500">Duration: </span>{formatDurationMinutes(session.duration_minutes)}</p>
            <p><span className="font-medium text-slate-500">Location: </span>{session.location || "—"}</p>
          </div>
          <p className="text-xs text-slate-500">Times are shown in your browser’s local timezone.</p>

          <section aria-label="Invigilators">
            <h3 className="text-sm font-semibold text-slate-900">Invigilators</h3>
            {invigilators.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">No invigilators assigned.</p>
            ) : (
              <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                {invigilators.map((person) => (
                  <li key={person.teacher_id}>{labelOrId(person.teacher_name, person.teacher_id)}</li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Learner roster">
            <h3 className="text-sm font-semibold text-slate-900">
              {rosterLabel} ({learners.length})
            </h3>
            {learners.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">No learners in this roster.</p>
            ) : (
              <ul className="mt-1 max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm">
                {learners.map((learner) => (
                  <li key={learner.learner_id} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="text-slate-800">
                      {learner.first_name} {learner.last_name}
                    </span>
                    <span className="text-slate-500">{learner.admission_number || ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}

export default function ExaminationSessionsPanel({ calendar = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const labels = useSessionLabels();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [classId, setClassId] = useState("");
  // Deep-link filters live in the URL so back/forward restores them while
  // the page stays mounted; unrelated params (e.g. tab) are preserved.
  const examinationId = searchParams.get("examination_id") || "";
  const paperId = searchParams.get("paper_id") || "";
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const previousUrlFilters = useRef({ examinationId, paperId });
  useEffect(() => {
    if (previousUrlFilters.current.examinationId !== examinationId
      || previousUrlFilters.current.paperId !== paperId) {
      previousUrlFilters.current = { examinationId, paperId };
      setPage(1);
    }
  }, [examinationId, paperId]);

  const setExaminationId = (value) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set("examination_id", value);
      else next.delete("examination_id");
      return next;
    }, { replace: true });
  };

  const params = {
    page,
    limit: PAGE_SIZE,
    status: status || undefined,
    class_id: classId || undefined,
    examination_id: examinationId || undefined,
    paper_id: paperId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  };
  const sessionsQuery = useQuery({
    enabled: !calendar,
    queryKey: ["scheduling", "sessions", params],
    queryFn: () => schedulingApi.sessions(params),
  });
  const rows = Array.isArray(sessionsQuery.data?.data) ? sessionsQuery.data.data : [];

  if (calendar) return <>
    <SchoolCalendar labels={labels} onSession={setSelectedId} />
    {selectedId && <SessionDetailDialog sessionId={selectedId} labels={labels} onClose={() => setSelectedId(null)} />}
  </>;

  const resetPage = (apply) => {
    apply();
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="schedule-panel flex flex-wrap gap-3" aria-label="Session filters">
        {labels.isAdmin && (
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Examination</span>
            <select
              className="input-field min-w-52"
              value={examinationId}
              onChange={(event) => resetPage(() => setExaminationId(event.target.value))}
              aria-label="Filter by examination"
            >
              <option value="">All examinations</option>
              {labels.examinations.map((exam) => (
                <option key={exam.id} value={exam.id}>{labelOrId(exam.title, exam.id)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Class</span>
          <select
            className="input-field min-w-52"
            value={classId}
            onChange={(event) => resetPage(() => setClassId(event.target.value))}
            aria-label="Filter by class"
          >
            <option value="">All classes</option>
            {labels.classes.map((klass) => (
              <option key={klass.id} value={klass.id}>{labelOrId(klass.name, klass.id)}</option>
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
              <option key={option || "all"} value={option}>{option || "All statuses"}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">From date</span>
          <input
            type="date"
            className="input-field"
            value={dateFrom}
            onChange={(event) => resetPage(() => setDateFrom(event.target.value))}
            aria-label="Sessions from date"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">To date</span>
          <input
            type="date"
            className="input-field"
            value={dateTo}
            onChange={(event) => resetPage(() => setDateTo(event.target.value))}
            aria-label="Sessions to date"
          />
        </label>
      </div>
      <p className="text-xs text-slate-500">Times use your browser’s local timezone.</p>
      {labels.labelsIncomplete && (
        <p className="text-xs text-slate-500">
          Name lookup is partial for very large schools; records beyond the loaded set show IDs.
        </p>
      )}

      {sessionsQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading sessions…</p>}
      <LoadError query={sessionsQuery} />

      {sessionsQuery.isSuccess && rows.length === 0 && (
        <EmptyState icon={CalendarClock} title="No sessions found" description="No examination sessions match the current filters." />
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="schedule-records table-compact w-full min-w-[760px]">
            <thead>
              <tr>
                <th>Starts</th>
                <th>Ends</th>
                <th>Examination</th>
                <th>Class</th>
                <th>Paper</th>
                <th>Location</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((session) => (
                <tr key={session.id}>
                  <td data-label="Starts">{formatSessionTimestamp(session.starts_at)}</td>
                  <td data-label="Ends">{formatSessionTimestamp(session.ends_at)}</td>
                  <td data-label="Examination">{labels.examinationLabel(session.examination_id)}</td>
                  <td data-label="Class">{labels.classLabel(session.class_id)}</td>
                  <td data-label="Paper">{labelOrId(null, session.paper_id)}</td>
                  <td data-label="Location">{session.location || "—"}</td>
                  <td data-label="Status"><StatusBadge status={session.status} /></td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      className="btn-secondary inline-flex items-center gap-1.5"
                      onClick={() => setSelectedId(session.id)}
                      aria-label={`View session starting ${formatSessionTimestamp(session.starts_at)}`}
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

      <Pagination meta={sessionsQuery.data?.meta} page={page} onPageChange={setPage} />

      {selectedId && (
        <SessionDetailDialog sessionId={selectedId} labels={labels} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}
