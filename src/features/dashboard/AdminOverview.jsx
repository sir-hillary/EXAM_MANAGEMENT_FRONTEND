import { useSchoolName } from "../../schoolConfig";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  BookOpen, CalendarCheck, ClipboardCheck, ClipboardList, GraduationCap,
  Megaphone, School, Users, CalendarClock, Wallet, UserRoundPlus,
} from "lucide-react";
import client from "../../api/client";
import CollectionsChart from "./CollectionsChart";
import RegisterActivity from "./RegisterActivity";
import FeeOverview from "./FeeOverview";
import StatusBadge from "../../components/ui/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";

const metrics = [
  { label: "Learners", path: "/academic/learners", to: "/academic-admin", icon: Users },
  { label: "Teachers", path: "/teaching/teachers", to: "/teaching", icon: GraduationCap },
  { label: "Classes", path: "/academic/classes", to: "/academic-admin", icon: School },
  { label: "Subjects", path: "/teaching/subjects", to: "/teaching", icon: BookOpen },
];

const shortcuts = [
  { to: "/students", label: "Students & admissions", icon: UserRoundPlus },
  { to: "/finance", label: "Finance", icon: Wallet },
  { to: "/scheduling", label: "Scheduling", icon: CalendarClock },
  { to: "/teaching", label: "Teaching & staff", icon: GraduationCap },
  { to: "/result-review", label: "Result review", icon: ClipboardList },
  { to: "/assessment-management", label: "Assessment management", icon: ClipboardCheck },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/communications", label: "Communications", icon: Megaphone },
];

// Existing request shape preserved verbatim: raw client, same endpoints,
// same page/limit parameters, same query keys as before this redesign.
const get = (path, params) => client.get(path, { params }).then((response) => response.data);

const totalOf = (data) => (typeof data?.meta?.total === "number" ? data.meta.total : null);

function LoadError({ query }) {
  if (!query.isError) return null;
  return (
    <span role="alert" className="block text-sm text-red-700">
      <span>{query.error.message || "Unable to load data."}</span>{" "}
      <button type="button" className="font-semibold underline" onClick={() => query.refetch()}>
        Retry
      </button>
    </span>
  );
}

const cardClass =
  "block rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm transition-colors hover:border-teal-600/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2";

function MetricCard({ metric, query }) {
  const Icon = metric.icon;
  const total = totalOf(query.data);
  const body = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-600">{metric.label}</span>
        <span className="rounded-xl bg-teal-50 p-2 text-teal-700">
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
      {query.isLoading ? (
        <span role="status" className="mt-4 block" aria-label={`Loading ${metric.label.toLowerCase()}`}>
          <span className="block h-9 w-24 animate-pulse rounded-md bg-slate-200" aria-hidden="true" />
        </span>
      ) : query.isError ? (
        <span className="mt-4 block">
          <LoadError query={query} />
        </span>
      ) : (
        <span className="mt-4 block text-3xl font-semibold text-navy-900">
          {total === null ? "Not available" : total.toLocaleString()}
        </span>
      )}
    </>
  );

  // The error branch stays a plain panel so the Retry button is never
  // nested inside a link.
  if (query.isError) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label={metric.label}>
        {body}
      </div>
    );
  }
  return (
    <Link
      to={metric.to}
      className={cardClass}
      aria-label={total === null ? metric.label : `${metric.label}: ${total.toLocaleString()}`}
    >
      {body}
    </Link>
  );
}

export default function AdminOverview() {
  const schoolName = useSchoolName();
  const counts = useQueries({
    queries: metrics.map((metric) => ({
      queryKey: ["admin-overview", metric.path], queryFn: () => get(metric.path, { page: 1, limit: 1 }),
    })),
  });
  const examinations = useQuery({ queryKey: ["admin-overview", "examinations"], queryFn: () => get("/examinations", { page: 1, limit: 5 }) });
  const year = useQuery({ queryKey: ["admin-overview", "year"], queryFn: () => get("/academic/years", { page: 1, limit: 1, status: "ACTIVE" }) });
  const yearRecord = year.data?.data?.[0];
  const term = useQuery({
    queryKey: ["admin-overview", "term", yearRecord?.id],
    queryFn: () => get(`/academic/years/${encodeURIComponent(yearRecord.id)}/terms`, { page: 1, limit: 1, status: "ACTIVE" }),
    enabled: !!yearRecord?.id,
  });
  const termRecord = term.data?.data?.[0];
  const examinationTotal = totalOf(examinations.data);
  const examinationRows = Array.isArray(examinations.data?.data) ? examinations.data.data : [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-navy-900 px-6 py-5 text-white">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">{schoolName}</p>
          <h1 className="mt-1 text-2xl font-bold">Overview</h1>
        </div>
        <div className="rounded-xl bg-white px-4 py-2 text-sm text-slate-700" aria-label="Academic calendar context">
          {year.isLoading && <p role="status" className="text-slate-500">Loading academic year…</p>}
          <LoadError query={year} />
          {year.isSuccess && !yearRecord && <p className="text-slate-600">No active academic year.</p>}
          {year.isSuccess && yearRecord && (
            <p>
              <span className="font-semibold text-navy-950">{yearRecord.name}</span>
              {term.isLoading && <span role="status" className="text-slate-500"> · Loading term…</span>}
              {term.isSuccess && (
                <span className="text-slate-600">
                  {" · "}
                  {termRecord?.name ?? "No active term."}
                </span>
              )}
            </p>
          )}
          {yearRecord && (
            <span className="mt-1 block">
              <LoadError query={term} />
            </span>
          )}
        </div>
      </header>

      {((year.isSuccess && year.data?.data?.length === 0) ||
        (yearRecord && term.isSuccess && term.data?.data?.length === 0)) && (
        <section aria-label="Academic setup" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2>{yearRecord ? "Review term dates" : "Set up the academic calendar"}</h2>
          <p className="mt-1 text-slate-600">
            {yearRecord ? "Select or create a term for the active academic year." :
              "Check existing years before creating a new one. Set up dates before adding classes and learners."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="btn-primary" to="/academic-admin">Open academic calendar</Link>
            <Link className="btn-secondary" to="/settings">Review school settings</Link>
          </div>
        </section>
      )}

      <section aria-label="School totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric, index) => (
          <MetricCard key={metric.path} metric={metric} query={counts[index]} />
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <CollectionsChart />
        <FeeOverview term={termRecord} />
      </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="School management shortcuts">
          <h2 className="font-semibold text-slate-900">School management</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {shortcuts.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  aria-label={label}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <RegisterActivity />
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Recent examinations">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Recent examinations</h2>
              <p className="mt-1 text-sm text-slate-600">
                {examinationTotal === null
                  ? "Examinations returned by the school database."
                  : `${examinationTotal.toLocaleString()} examination${examinationTotal === 1 ? "" : "s"} in total.`}
              </p>
            </div>
            <Link to="/result-review" className="btn-secondary">
              <ClipboardList size={16} aria-hidden="true" /> Review results
            </Link>
          </div>

          {examinations.isLoading && (
            <div role="status" aria-label="Loading examinations" className="space-y-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center justify-between gap-3" aria-hidden="true">
                  <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" />
                  <div className="h-6 w-20 animate-pulse rounded-full bg-slate-200" />
                </div>
              ))}
            </div>
          )}
          <LoadError query={examinations} />
          {examinations.isSuccess && examinationRows.length === 0 && (
            <EmptyState
              icon={ClipboardList}
              title="No examinations found"
              description="Examinations created for the school will appear here."
            />
          )}
          {examinations.isSuccess && examinationRows.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {examinationRows.map((exam) => (
                <li key={exam.id}>
                  <Link
                    to={`/examinations/${exam.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    aria-label={exam.title}
                  >
                    <span className="font-medium text-slate-800">{exam.title}</span>
                    <StatusBadge status={exam.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

      </div>
    </div>
  );
}
