import "../examinations/examWorkspace.css";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { assessmentsApi } from "../../api/assessments.api.js";
import PageHeader from "../../components/ui/PageHeader";
import {
  assessmentErrorMessage,
  formatAssessmentDate,
  paperStatusClasses,
  paperStatusLabel,
  paperWorkspaceHref,
} from "./assessmentUtils.js";

const PAGE_SIZE = 20;

function examDates(row) {
  return [
    row.examination_starts_on ? formatAssessmentDate(row.examination_starts_on) : "Not set",
    row.examination_ends_on ? formatAssessmentDate(row.examination_ends_on) : "Not set",
  ].join(" – ");
}

export default function AssessmentWorkspace() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const papersQuery = useQuery({
    queryKey: ["assigned-papers", page],
    queryFn: () => assessmentsApi.assignedPapers({ page, limit: PAGE_SIZE }),
  });
  const rows = papersQuery.data?.data ?? [];
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleRows = rows.filter((row) => {
    const matchesStatus = !status || row.submission_status === status;
    const searchable = [
      row.examination_title,
      row.examination_status,
      row.class_name,
      row.subject_name,
      row.subject_code,
      row.paper_code,
      row.paper_title,
    ].filter(Boolean).join(" ").toLocaleLowerCase();
    return matchesStatus && (!normalizedSearch || searchable.includes(normalizedSearch));
  });
  const meta = papersQuery.data?.meta;

  return (
    <div className="exam-workspace mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        action={<Link className="btn-primary" to="/assessments/division">Division papers</Link>}
        title="My assessments"
        description="Open an examination paper assigned to your current class and subject responsibilities."
      />

      {meta && <div className="exam-summary">
        <div><strong>{meta.total}</strong> Assigned papers</div>
        <div><strong>{visibleRows.length}</strong> Shown on this page</div>
        <div><strong>{visibleRows.filter(row=>row.submission_status==="SUBMITTED").length}</strong> Submitted in view</div>
      </div>}
      <section aria-label="Assigned paper filters" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-800">
          Search assigned papers
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Examination, class, subject or paper"
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
        <label className="text-sm font-medium text-slate-800">
          Paper submission status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </label>
      </section>

      {papersQuery.isLoading ? (
        <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading assigned papers…
        </p>
      ) : null}
      {papersQuery.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p>{assessmentErrorMessage(papersQuery.error)}</p>
          <button type="button" onClick={() => papersQuery.refetch()} className="mt-2 font-semibold underline">
            Try again
          </button>
        </div>
      ) : null}
      {papersQuery.isSuccess && meta?.total === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <ClipboardCheck size={28} className="mx-auto text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-semibold text-slate-900">No currently assigned papers</h2>
          <p className="mt-1 text-sm text-slate-600">
            Papers appear here when an active class-subject assignment matches a configured examination paper.
          </p>
        </div>
      ) : null}
      {papersQuery.isSuccess && meta?.total > 0 && visibleRows.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          No assigned papers match these filters on this page.
        </p>
      ) : null}

      {visibleRows.length > 0 ? (
        <section aria-label="Assigned examination papers" className="space-y-3">
          {visibleRows.map((row) => (
            <article key={row.paper_id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[#0B1F38]">
                      {row.examination_title}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      Examination {row.examination_status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    {row.class_name} · {row.subject_name} · {row.paper_code} — {row.paper_title}
                  </p>
                  <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Examination dates</dt>
                      <dd className="mt-0.5 text-slate-800">{examDates(row)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Maximum marks</dt>
                      <dd className="mt-0.5 text-slate-800">{row.maximum_marks}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Paper workflow</dt>
                      <dd className="mt-0.5">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${paperStatusClasses(row.submission_status)}`}>
                          {paperStatusLabel(row.submission_status)}
                        </span>
                      </dd>
                    </div>
                    {row.submitted_at ? (
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last submitted</dt>
                        <dd className="mt-0.5 text-slate-800">{formatAssessmentDate(row.submitted_at)}</dd>
                      </div>
                    ) : null}
                    {row.reopened_at ? (
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Reopened</dt>
                        <dd className="mt-0.5 text-slate-800">
                          {formatAssessmentDate(row.reopened_at)}
                          {row.reopen_reason ? ` · ${row.reopen_reason}` : ""}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
                <Link
                  to={paperWorkspaceHref(row)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                >
                  {row.submission_status === "SUBMITTED"
                    ? "View submitted paper"
                    : row.submission_status === "REOPENED"
                      ? "Correct reopened paper"
                      : "Enter assessments"}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {meta?.total_pages > 1 ? (
        <nav aria-label="Assigned paper pages" className="flex items-center justify-between rounded-xl bg-white p-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600">Page {page} of {meta.total_pages}</span>
          <button
            type="button"
            disabled={page >= meta.total_pages}
            onClick={() => setPage((current) => current + 1)}
            className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      ) : null}
    </div>
  );
}
