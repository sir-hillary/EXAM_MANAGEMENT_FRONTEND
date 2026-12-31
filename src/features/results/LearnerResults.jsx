import GuardianReports from "./GuardianReports";
import "../examinations/examWorkspace.css";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { learnerPortalApi } from "../../api/learnerPortal.api";
import ManagementDirectory from "../academic/ManagementDirectory";
import Score from "./Score";

const GUARDIAN_ROLES = ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"];
const LEARNER_ROLES = ["learner", "LEARNER"];

function Feedback({ query }) {
  if (query.isLoading) return <p role="status" className="text-sm text-slate-500">Loading…</p>;
  if (query.isError) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <p>{query.error?.response?.data?.error ?? query.error.message ?? "Unable to load your information."}</p>
    <button type="button" className="mt-2 font-semibold underline" onClick={() => query.refetch()}>Try again</button>
  </div>;
  return null;
}

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function LearnerResults() {
  const layout = useState(true);
  const [page, setPage] = useState(1);
  const [linkedLearnerPage, setLinkedLearnerPage] = useState(1);
  const [selectedLearnerId, setSelectedLearnerId] = useState("");
  const { role, roles = [] } = useAuth();
  const assignedRoles = roles.length > 0 ? roles : role ? [role] : [];
  const isLearner = assignedRoles.some((value) => LEARNER_ROLES.includes(value));
  const isGuardian = !isLearner && assignedRoles.some((value) => GUARDIAN_ROLES.includes(value));
  const profile = useQuery({
    queryKey: ["learner-portal", isGuardian ? "guardian-me" : "me"],
    queryFn: isGuardian ? learnerPortalApi.guardianMe : learnerPortalApi.me,
  });
  const linkedLearners = useQuery({
    queryKey: ["learner-portal", "guardian-learners", linkedLearnerPage],
    queryFn: () => learnerPortalApi.guardianLearners({ page: linkedLearnerPage, limit: 100 }),
    enabled: isGuardian,
  });
  const availableLearners = linkedLearners.data?.data ?? [];
  const selectedLearner = availableLearners.find((learner) => learner.id === selectedLearnerId)
    ?? availableLearners[0];
  const learnerId = isLearner
    ? profile.data?.data?.id
    : isGuardian && linkedLearners.isSuccess
      ? selectedLearner?.id
      : null;
  const results = useQuery({
    queryKey: ["learner-portal", "published", learnerId, page],
    queryFn: () => learnerPortalApi.published(learnerId, page),
    enabled: Boolean(learnerId),
  });
  const columns = [
    { key: "record_type", header: "Result", render: (row) => row.record_type === "EXAMINATION" ? "Overall examination" : row.record_type === "SUBJECT_EXAM" ? "Subject examination" : "Result" },
    { key: "examination_id", header: "Examination ID", render: (row) => <span className="break-all font-mono text-xs">{row.examination_id ?? "—"}</span> },
    { key: "class_id", header: "Class ID", render: (row) => <span className="break-all font-mono text-xs">{row.class_id ?? "—"}</span> },
    { key: "examination_subject_id", header: "Subject ID", render: (row) => row.examination_subject_id ? <span className="break-all font-mono text-xs">{row.examination_subject_id}</span> : "—" },
    { key: "earned_marks", header: "Marks", render: (row) => row.earned_marks == null || row.maximum_marks == null ? "—" : `${row.earned_marks} / ${row.maximum_marks}` },
    { key: "percentage", header: "Percentage", render: (row) => <Score value={row.percentage} /> },
    { key: "version_number", header: "Calculation version", render: (row) => row.version_number == null ? "—" : `Version ${row.version_number}` },
    { key: "published_at", header: "Published", render: (row) => formatTime(row.published_at) },
  ];

  return (
    <div className="exam-workspace mx-auto max-w-6xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-teal-700">Learner portal</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1F38]">{isGuardian ? "Linked learner results" : "Your published results"}</h1>
          <p className="mt-1 text-sm text-slate-600">View the latest results published by your school.</p>
        </div>
        <BookOpenCheck aria-hidden="true" size={28} className="text-blue-700" />
      </header>
      {assignedRoles.some(value => GUARDIAN_ROLES.includes(value)) && <GuardianReports initial={isGuardian ? learnerId : null} />}
      <section aria-label={isGuardian ? "Guardian profile" : "Your profile"} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <Feedback query={profile} />
        {profile.data?.data && (isGuardian
          ? <div>
            <p className="font-semibold text-slate-900">{profile.data.data.first_name} {profile.data.data.last_name}</p>
            <p className="mt-1 text-sm text-slate-600">Guardian profile</p>
          </div>
          : <div>
            <p className="font-semibold text-slate-900">{profile.data.data.first_name} {profile.data.data.last_name}</p>
            <p className="mt-1 text-sm text-slate-600">Admission number: {profile.data.data.admission_number}</p>
          </div>)}
      </section>

      {isGuardian ? (
        <section aria-label="Authorized linked learners" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Learners you can access</h2>
          <Feedback query={linkedLearners} />
          {linkedLearners.isSuccess && availableLearners.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No active learners with a verified relationship are currently linked to your account.
            </p>
          ) : null}
          {linkedLearners.isSuccess && selectedLearner ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              {linkedLearners.data.meta?.total > 1 ? (
                <label htmlFor="linked-learner" className="block text-sm font-medium text-slate-800">
                  Select learner
                  <select
                    id="linked-learner"
                    value={selectedLearner.id}
                    onChange={(event) => {
                      setSelectedLearnerId(event.target.value);
                      setPage(1);
                    }}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm sm:min-w-72"
                  >
                    {availableLearners.map((learner) => (
                      <option key={learner.id} value={learner.id}>
                        {learner.display_name || `${learner.first_name} ${learner.last_name}`} · {learner.admission_number}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div>
                  <p className="font-semibold text-slate-900">{selectedLearner.display_name || `${selectedLearner.first_name} ${selectedLearner.last_name}`}</p>
                  <p className="mt-1 text-sm text-slate-600">Admission number: {selectedLearner.admission_number}</p>
                </div>
              )}
              {linkedLearners.data.meta?.total_pages > 1 ? (
                <nav aria-label="Linked learner pages" className="flex items-center gap-2 text-xs text-slate-600">
                  <button type="button" className="btn-secondary" disabled={linkedLearnerPage <= 1} onClick={() => setLinkedLearnerPage((current) => Math.max(1, current - 1))}>Previous</button>
                  <span>{linkedLearnerPage} / {linkedLearners.data.meta.total_pages}</span>
                  <button type="button" className="btn-secondary" disabled={linkedLearnerPage >= linkedLearners.data.meta.total_pages} onClick={() => setLinkedLearnerPage((current) => current + 1)}>Next</button>
                </nav>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {learnerId ? (
        <section aria-label="Published examination results" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Examination results</h2>
          <Feedback query={results} />
          {results.isSuccess && <ManagementDirectory layout={layout} primary="record_type" icon={BookOpenCheck} meta={results.data.meta} data={results.data.data} columns={columns} keyField="result_record_id" emptyMessage="No published results are available." />}
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page} of {Math.max(results.data?.meta?.total_pages ?? 0, 1)}</span>
            <button type="button" className="btn-secondary" disabled={!results.data?.meta || page >= results.data.meta.total_pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
