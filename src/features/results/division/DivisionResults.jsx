import DivisionNavigation from "../../examinations/DivisionNavigation";
import Publication from "./Publication";
import "../../examinations/examWorkspace.css";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../context/AuthContext";
import { divisionResults as api } from "../../../api/divisionResults.api";
import { divisionExams } from "../../../api/divisionExams.api";
import { divisionPapers } from "../../../api/divisionAssessments.api";
import { academicApi } from "../../../api/academic.api";
import { allPages } from "../../../api/examinationTemplates.api";
import { Notice } from "../../examinations/templates/TemplateExaminers";
import Pagination from "../../../components/ui/Pagination";
import Dialog from "../../../components/ui/Dialog";
import Performance from "./Performance";

const base = "/division-results";
const options = { retry: false, gcTime: 0, staleTime: 0 };
const reasons = {
  EXAM_NOT_ACTIVE: "Activate the exam first.",
  EMPTY_ROSTER: "No learners on this roster.",
  PAPER_COUNT_MISMATCH: "Paper count differs from the saved plan.",
  PAPER_PLAN_MISMATCH: "Check paper subjects and maximum marks.",
  ROSTER_CHANGED: "Class roster has changed.",
  PAPER_NOT_SUBMITTED: "Paper awaiting submission",
  MISSING_ASSESSMENT: "Missing assessments",
  INCOMPLETE: "Incomplete assessments",
  UNRESOLVED_EXEMPTION_POLICY: "Exemptions awaiting a grading policy",
};

function Directory({ scope }) {
  const [division, setDivision] = useState(""),
    [page, setPage] = useState(1);
  const divisions = useQuery({
    ...options,
    queryKey: [...scope, "divisions"],
    queryFn: () => allPages(academicApi.divisions),
  });
  const exams = useQuery({
    ...options,
    queryKey: [...scope, "list", division, page],
    queryFn: () => divisionExams.list({ division_id: division || undefined, page, limit: 12 }),
  });
  return (
    <>
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="exam-kicker">Internal review</p>
          <h1>Division results</h1>
          <Link className="btn-secondary" to="/term-results">Term results</Link>
        </div>
        <Link className="btn-secondary" to="/examinations/division">
          Division exams
        </Link>
      </header>
      <label className="block text-sm font-semibold">
        Division
        <select
          className="input-field"
          value={division}
          onChange={(e) => {
            setDivision(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All divisions</option>
          {divisions.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <Notice query={divisions} />
      <Notice query={exams} />
      {exams.isSuccess && (
        <>
          {!exams.data.data.length && <p className="settings-box">No division exams in this selection.</p>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {exams.data.data.map((e) => (
              <Link
                className="settings-box space-y-2"
                key={e.examination_id}
                to={
                  e.status === "DRAFT"
                    ? "/examinations/division/" + e.examination_id
                    : base + "/" + e.examination_id
                }
              >
                <p className="exam-kicker">
                  {divisions.data?.find((d) => d.id === e.division_id)?.name} · {e.status}
                </p>
                <h2>{e.title}</h2>
                <p>
                  {e.starts_on} – {e.ends_on}
                </p>
                <p className="text-sm font-semibold text-teal-800">
                  {e.status === "DRAFT" ? "Review draft" : "Results and ranking"} →
                </p>
              </Link>
            ))}
          </div>
          <Pagination meta={exams.data.meta} page={page} setPage={setPage} />
        </>
      )}
    </>
  );
}

function History({ scope, id, select }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...options,
    queryKey: [...scope, "history", page],
    queryFn: () => api.versions(id, page),
  });
  return (
    <section className="settings-box space-y-3">
      <h2>Calculation history</h2>
      <Notice query={query} />
      {query.isSuccess && (
        <>
          {query.data.data.map((v) => (
            <button
              className="flex items-center justify-between w-full gap-2 rounded-xl bg-slate-50 p-3 text-left"
              key={v.version}
              onClick={() => select(v.version)}
            >
              <strong>Version {v.version}</strong>
              <span className="text-sm">{new Date(v.calculated_at).toLocaleString()} →</span>
            </button>
          ))}
          <Pagination page={page} meta={query.data.meta} setPage={setPage} />
        </>
      )}
    </section>
  );
}

function Review({ scope, id }) {
  const cache = useQueryClient();
  const [token, confirm] = useState(null),
    [view, setView] = useState("current");
  const ready = useQuery({
    ...options,
    queryKey: [...scope, "readiness"],
    queryFn: () => api.readiness(id),
    refetchInterval: 60000,
  });
  const r = ready.isSuccess ? ready.data : null;
  const papers = useQuery({
    ...options,
    queryKey: [...scope, "papers", r?.source_token],
    enabled: !!r?.blockers.some((b) => b.paper_id),
    queryFn: async () =>
      new Map((await allPages(divisionPapers.list, { examination_id: id })).map((p) => [p.paper_id, p])),
  });
  const historical = typeof view === "number";
  const result = useQuery({
    ...options,
    queryKey: [...scope, "result", view, r?.source_token],
    queryFn: () => (historical ? api.version(id, view) : api.current(id)),
    enabled: !!r && (historical || (view === "current" && r.current)),
  });
  const refresh = () => cache.invalidateQueries({ queryKey: scope });
  const calculation = useMutation({
    mutationFn: (value) => api.calculate(id, value),
    retry: false,
    onSuccess: () => setView("current"),
    onSettled: () => {
      confirm(null);
      return refresh();
    },
  });
  const plan = useQuery({ ...options, queryKey: [...scope, "plan"], queryFn: () => divisionExams.get(id) });
  const data = result.isSuccess ? result.data : null;
  const matched =
    data &&
    r &&
    data.current &&
    r.current &&
    data.source_token === r.source_token &&
    data.version === r.latest_version;
  const busy = calculation.isPending || ready.isFetching;
  return (
    <>
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="exam-kicker">Division results · Administration</p>
          <h1>{plan.data?.title || "Exam results"}</h1>
          {plan.data && (
            <p>
              {plan.data.starts_on} – {plan.data.ends_on}
            </p>
          )}
        </div>
        <Link className="btn-secondary" to={base}>
          All exams
        </Link>
      </header>
      <Notice query={plan} />
      {plan.data && <DivisionNavigation id={id} current="results" />}
      <Notice query={ready} />
      {r && (
        <>
          <div className="exam-summary">
            {[
              [r.learner_count, "Learners"],
              [r.classes.length, "Classes"],
              [r.paper_count, "Papers"],
            ].map(([value, label]) => (
              <div key={label}>
                <strong>{value}</strong>
                {label}
              </div>
            ))}
          </div>
          <section className="settings-box space-y-3">
            <div className="flex flex-wrap justify-between gap-2 items-center">
              <h2>
                {r.current ? (matched ? "Results up to date" : "Calculation available") : r.ready ? "Ready to calculate" : "Calculation blocked"}
              </h2>
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  calculation.reset();
                  refresh();
                }}
              >
                Refresh readiness
              </button>
            </div>
            {!!r.latest_version && !r.current && (
              <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">
                Version {r.latest_version} is out of date. Recalculate after all issues are resolved.
              </p>
            )}
            <Notice query={papers} />
            {r.blockers.length > 0 && (
              <ul className="max-h-72 space-y-2 overflow-auto">
                {r.blockers.map((b, i) => {
                  const paper = papers.data?.get(b.paper_id);
                  const room = r.classes.find((c) => c.class_id === b.class_id);
                  return (
                    <li className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950" key={i}>
                      {room && (
                        <strong>
                          {room.grade_name} · {room.class_name} —{" "}
                        </strong>
                      )}
                      {paper && (
                        <span>
                          {paper.subject.name} (
                          {paper.subject.components.map((c) => c.subject_code).join(" + ")}) ·{" "}
                        </span>
                      )}
                      {reasons[b.code] || b.code}
                      {b.count != null && " (" + b.count + ")"}
                      {b.paper_id && (
                        <Link
                          className="ml-2 inline-block underline py-1"
                          to={"/assessments/division/" + b.paper_id + "?exam=" + id}
                        >
                          Inspect paper
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              {!r.current && (
                <button
                  className="btn-primary"
                  disabled={!r.ready || busy}
                  onClick={() => confirm(r.source_token)}
                >
                  {r.latest_version ? "Recalculate results" : "Calculate results"}
                </button>
              )}
              {!!r.latest_version && (
                <button
                  className="btn-secondary"
                  onClick={() => setView(view === "history" ? "current" : "history")}
                >
                  {view === "history" ? "Back to results" : "Version history"}
                </button>
              )}
            </div>
            {calculation.isError && <p role="alert">{calculation.error.message}</p>}
          </section>
          {view === "current" && !!r.latest_version && (
            <Publication scope={scope} exam={id} version={matched ? data.version : null} title={plan.data?.title || "Division exam"} />
          )}
          {view === "history" ? (
            <History scope={scope} id={id} select={setView} />
          ) : (
            <>
              {historical && (
                <div className="flex flex-wrap justify-between items-center gap-2 rounded-xl bg-amber-50 p-3">
                  <strong>Historical view · Version {view}</strong>
                  <button className="btn-secondary" onClick={() => setView("current")}>
                    Exit history
                  </button>
                </div>
              )}
              <Notice query={result} />
              {data && (historical || matched) ? (
                <Performance key={view + "-" + data.version} result={data} historical={historical} />
              ) : data && r.current ? (
                <p role="alert">Results changed. Refresh readiness.</p>
              ) : null}
            </>
          )}
          {token && (
            <Dialog
              title="Calculate division results?"
              busy={calculation.isPending}
              onClose={() => confirm(null)}
            >
              <p>
                {plan.data?.title} · {r.learner_count} learners. This saves an internal version without
                publishing results to families.
              </p>
              {token !== r.source_token && <p role="alert">Sources changed. Close and review again.</p>}
              <button
                className="btn-primary"
                disabled={busy || !r.ready || token !== r.source_token}
                onClick={() => calculation.mutate(token)}
              >
                Confirm calculation
              </button>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
export default function DivisionResults() {
  const { user, role, roles } = useAuth();
  const { id } = useParams();
  if (!(roles?.length ? roles : [role]).some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  const scope = ["division-results", user?.id ?? user?.email, id];
  return (
    <main key={JSON.stringify(scope)} className="exam-workspace mx-auto max-w-7xl space-y-4 wrap-anywhere">
      {id ? <Review scope={scope} id={id} /> : <Directory scope={scope} />}
    </main>
  );
}
