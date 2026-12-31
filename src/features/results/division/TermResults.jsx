import Publication from "./Publication";
import "../../examinations/examWorkspace.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../context/AuthContext";
import { termResults } from "../../../api/termResults.api";
import { divisionExams } from "../../../api/divisionExams.api";
import { academicApi } from "../../../api/academic.api";
import { allPages } from "../../../api/examinationTemplates.api";
import { Notice } from "../../examinations/templates/TemplateExaminers";
import Pagination from "../../../components/ui/Pagination";
import Dialog from "../../../components/ui/Dialog";
import Performance from "./Performance";

const blockers = {
  EXAM_BLOCKED: "Resolve outstanding assessment issues.",
  EXAM_NOT_CALCULATED: "Calculate individual results first.",
  EXAM_STALE: "Recalculate individual results.",
  ROSTER_MISMATCH: "Learner lists differ between exams.",
};
function useLoad(queryKey, queryFn, enabled = true) {
  return useQuery({ queryKey, queryFn, enabled, retry: false, gcTime: 0, staleTime: 0 });
}
function Picker({ label, query, value, change, disabled }) {
  return (
    <div>
      <label className="font-semibold text-sm">
        {label}
        <select
          className="input-field"
          value={value}
          onChange={(e) => change(e.target.value)}
          disabled={disabled || !query.isSuccess}
        >
          <option value="">Choose {label.toLowerCase()}</option>
          {query.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <Notice query={query} />
    </div>
  );
}
function Editor({ plan, exams, save, cancel }) {
  const [base] = useState(plan?.version ?? 0);
  const [weights, set] = useState(() =>
    Object.fromEntries((plan?.exams ?? []).map((e) => [e.examination_id, String(e.weight_percentage)])),
  );
  const [reason, explain] = useState("");
  const ids = Object.keys(weights);
  const units = (id) => Math.round(Number(weights[id]) * 100);
  const total = ids.reduce((n, id) => n + (Number.isFinite(units(id)) ? units(id) : 0), 0);
  const valid = (id) => /^\d{1,3}(\.\d{1,2})?$/.test(weights[id]) && units(id) > 0 && units(id) <= 10000;
  const stale = base !== (plan?.version ?? 0);
  const canSave =
    !stale && ids.length <= 20 && ids.every(valid) && total === 10000 && reason.trim() && !save.isPending;
  return (
    <form
      className="settings-box space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave)
          save.mutate({
            expected_version: base,
            reason: reason.trim(),
            exams: ids.map((id) => ({ examination_id: id, weight_percentage: units(id) / 100 })),
          });
      }}
    >
      <h2>Exam weights</h2>
      <p>
        Select up to 20 exams. The first selection sets report order and labels. Use positive percentages with
        up to two decimal places.
      </p>
      <div className="rounded-xl bg-slate-50 p-3 space-y-2">
        <strong aria-live="polite">
          {(total / 100).toFixed(2)}% allocated · {ids.length} selected
        </strong>
        <div className="flex h-3 rounded-full overflow-hidden bg-slate-200">
          {ids.map(
            (id, i) =>
              valid(id) && (
                <span
                  key={id}
                  style={{
                    width: weights[id] + "%",
                    backgroundColor: "hsl(" + ((i * 79 + 170) % 360) + " 60% 37%)",
                  }}
                />
              ),
          )}
        </div>
        <p>
          {total === 10000
            ? "Weights total 100%"
            : (Math.abs(10000 - total) / 100).toFixed(2) + (total > 10000 ? "% over budget" : "% remaining")}
        </p>
      </div>
      {!exams.length && (
        <p>
          No exams for this term.{" "}
          <Link className="underline" to="/examinations/division">
            Create a division exam
          </Link>
        </p>
      )}
      <fieldset disabled={save.isPending} className="grid gap-3 lg:grid-cols-2">
        {exams.map(({ examination_id: id, title, status }) => {
          const checked = id in weights;
          return (
            <div key={id} className="border rounded-xl p-3 flex flex-wrap gap-3 items-center justify-between">
              <label className="flex items-center gap-3 min-h-11">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={checked}
                  disabled={!checked && ids.length >= 20}
                  onChange={() => {
                    const next = { ...weights };
                    if (checked) delete next[id];
                    else next[id] = "";
                    set(next);
                  }}
                />
                <span>
                  {title}
                  <small className="block">
                    {status}
                    {checked && " · #" + (ids.indexOf(id) + 1)}
                  </small>
                </span>
              </label>
              {checked && (
                <label className="w-28">
                  Weight %
                  <input
                    aria-label={title + " weight"}
                    className="input-field"
                    inputMode="decimal"
                    value={weights[id]}
                    aria-invalid={!valid(id)}
                    onChange={(e) => set({ ...weights, [id]: e.target.value })}
                  />
                </label>
              )}
            </div>
          );
        })}
      </fieldset>
      <label className="block">
        Reason for this plan
        <textarea
          className="input-field"
          value={reason}
          maxLength={500}
          disabled={save.isPending}
          onChange={(e) => explain(e.target.value)}
        />
      </label>
      {stale && <p role="alert">A newer plan exists. Discard this draft and review the latest plan.</p>}
      {save.isError && <p role="alert">{save.error.message}</p>}
      <p>Saving creates a new plan. Previous results remain in history until you calculate a new version.</p>
      <div className="flex gap-2 flex-wrap">
        <button className="btn-primary" disabled={!canSave}>
          {save.isPending ? "Saving…" : "Save plan"}
        </button>
        <button type="button" disabled={save.isPending} className="btn-secondary" onClick={cancel}>
          Discard draft
        </button>
      </div>
    </form>
  );
}
function History({ api, scope, plans, exams, select }) {
  const [page, setPage] = useState(1);
  const q = useLoad([...scope, "history", plans, page], () => api.history(plans, page));
  return (
    <section className="settings-box space-y-3">
      <h2>{plans ? "Plan history" : "Result history"}</h2>
      <Notice query={q} />
      {q.data?.data.map((row) => (
        <div key={row.version} className="border-t pt-3 space-y-2">
          <strong>
            Version {row.version} · {new Date(row.created_at ?? row.calculated_at).toLocaleString()}
          </strong>
          {plans ? (
            <>
              <p>{row.reason}</p>
              {row.exams.map((e) => (
                <p key={e.examination_id}>
                  {exams.find((item) => item.examination_id === e.examination_id)?.title ?? e.examination_id}{" "}
                  · {e.weight_percentage}%
                </p>
              ))}
            </>
          ) : (
            <div>
              <button className="btn-secondary" onClick={() => select(row.version)}>
                View version {row.version} · Plan {row.plan_version}
              </button>
            </div>
          )}
        </div>
      ))}
      {q.data?.data.length === 0 && <p>No saved versions yet.</p>}
      <Pagination meta={q.data?.meta} page={page} setPage={setPage} />
    </section>
  );
}
function Snapshot({ scope, api, version, ready, title }) {
  const q = useLoad([...scope, "snapshot", version ?? ready.source_token], () => api.result(version));
  const data = q.data;
  if (!q.isSuccess) return <Notice query={q} />;
  if (
    !version &&
    (!data.current || data.source_token !== ready.source_token || data.version !== ready.latest_version)
  )
    return <p role="alert">Results changed. Refresh the term.</p>;
  return (
    <section className="space-y-3">
      <h2>
        {title} · Plan {data.plan_version}
      </h2>
      {data.snapshot.sources.map((e) => (
        <p className="text-sm" key={e.examination_id}>
          {e.title} · v{e.version} · {e.weight_percentage}%
        </p>
      ))}
      <Performance
        key={data.version}
        historical={!!version}
        result={{ ...data, snapshot: { ...data.snapshot, title } }}
      />
    </section>
  );
}
function Workspace({ scope, division, term, title }) {
  const api = termResults(division, term);
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: scope });
  const plan = useLoad([...scope, "plan"], api.plan);
  const exams = useLoad([...scope, "choices"], () =>
    allPages(divisionExams.list, { division_id: division, term_id: term }),
  );
  const readiness = useLoad([...scope, "ready", plan.data?.version], api.readiness, !!plan.data);
  const [editing, edit] = useState(false),
    [token, confirm] = useState(null),
    [tab, show] = useState("Overview"),
    [version, select] = useState(null);
  const save = useMutation({
    mutationFn: api.save,
    retry: false,
    onSuccess: (data) => {
      qc.setQueryData([...scope, "plan"], data);
      edit(false);
    },
    onSettled: refresh,
  });
  const calc = useMutation({
    mutationFn: api.calculate,
    retry: false,
    onSettled: () => {
      confirm(null);
      return refresh();
    },
  });
  const r =
    readiness.isSuccess && plan.isSuccess && readiness.data?.plan_version === plan.data?.version
      ? readiness.data
      : null;
  const busy = save.isPending || calc.isPending || plan.isFetching || readiness.isFetching;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {["Overview", "Plan history", "Result history"].map((name) => (
          <button
            key={name}
            disabled={editing || calc.isPending}
            aria-pressed={tab === name}
            className={tab === name ? "btn-primary" : "btn-secondary"}
            onClick={() => {
              select(null);
              show(name);
            }}
          >
            {name}
          </button>
        ))}
        <button className="btn-secondary" disabled={busy} onClick={() => refresh()}>
          Refresh
        </button>
      </div>
      <Notice query={plan} />
      <Notice query={exams} />
      {tab !== "Overview" ? (
        version ? (
          <>
            <button className="btn-secondary" onClick={() => select(null)}>
              Back to history
            </button>
            <Snapshot {...{ scope, api, version, title }} />
          </>
        ) : (
          <History
            key={tab}
            {...{ scope, api, select }}
            plans={tab === "Plan history"}
            exams={exams.data ?? []}
          />
        )
      ) : editing ? (
        <Editor plan={plan.data} exams={exams.data ?? []} save={save} cancel={() => edit(false)} />
      ) : (
        plan.isSuccess && (
          <>
            <section className="settings-box space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <h2>{plan.data ? "Weighting plan · v" + plan.data.version : "No weighting plan yet"}</h2>
                <button
                  className="btn-secondary"
                  disabled={busy || !exams.isSuccess}
                  onClick={() => {
                    save.reset();
                    calc.reset();
                    edit(true);
                  }}
                >
                  {plan.data ? "Edit weights" : "Create plan"}
                </button>
              </div>
              <p>{plan.data?.reason}</p>
              <Notice query={readiness} />
              {readiness.isSuccess && !r && <p role="alert">Plan changed. Refresh the term.</p>}
              {r && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {r.sources.map((e) => (
                      <article key={e.examination_id} className="rounded-xl border p-4 space-y-2">
                        <p className="exam-kicker">{e.weight_percentage}% of term</p>
                        <h3 className="font-bold">{e.title}</h3>
                        <p>
                          {e.current
                            ? "Version " + e.version + " · " + e.learner_count + " learners"
                            : "Awaiting current results"}
                        </p>
                        {r.blockers
                          .filter((b) => b.examination_id === e.examination_id)
                          .map((b) => (
                            <p key={b.code} className="text-amber-800">
                              {blockers[b.code] ?? b.code}
                            </p>
                          ))}
                        <Link
                          className="underline"
                          to={
                            (exams.data?.find((x) => x.examination_id === e.examination_id)?.status ===
                            "DRAFT"
                              ? "/examinations/division/"
                              : "/division-results/") + e.examination_id
                          }
                        >
                          Review exam
                        </Link>
                      </article>
                    ))}
                  </div>
                  {!r.current && (
                    <>
                      <p>
                        {r.latest_version ? "Previous results are out of date. " : ""}
                        {r.ready
                          ? "Ready to consolidate."
                          : "Resolve the exam issues above before calculation."}
                      </p>
                      <button
                        className="btn-primary"
                        disabled={busy || !r.ready}
                        onClick={() => confirm(r.source_token)}
                      >
                        Calculate term results
                      </button>
                    </>
                  )}
                </>
              )}
              {calc.isError && <p role="alert">{calc.error.message}</p>}
            </section>
            {!!r?.latest_version && <Publication scope={scope} division={division} term={term} title={title} version={r.current ? r.latest_version : null} />}
            {r?.current && <Snapshot {...{ scope, api, title }} ready={r} />}
            {token && (
              <Dialog title="Calculate term results?" busy={calc.isPending} onClose={() => confirm(null)}>
                <p>
                  {title} · Plan {plan.data.version}. Individual results will stay unchanged.
                </p>
                {token !== r?.source_token && <p role="alert">Inputs changed. Close and review again.</p>}
                <button className="btn-secondary" disabled={calc.isPending} onClick={() => confirm(null)}>
                  Cancel
                </button>
                <button
                  className="btn-primary"
                  disabled={busy || !r?.ready || token !== r.source_token}
                  onClick={() => calc.mutate(token)}
                >
                  Confirm calculation
                </button>
              </Dialog>
            )}
          </>
        )
      )}
    </>
  );
}
function Directory({ scope }) {
  const [division, setDivision] = useState(""),
    [year, setYear] = useState(""),
    [term, setTerm] = useState("");
  const divisions = useLoad([...scope, "divisions"], () => allPages(academicApi.divisions));
  const years = useLoad([...scope, "years"], () => allPages(academicApi.years));
  const terms = useLoad([...scope, "terms", year], () => allPages((p) => academicApi.terms(year, p)), !!year);
  const title = [
    [divisions, division],
    [years, year],
    [terms, term],
  ]
    .map(([q, id]) => q.data?.find((item) => item.id === id)?.name)
    .join(" · ");
  return (
    <main className="exam-workspace mx-auto max-w-7xl space-y-4 wrap-anywhere">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="exam-kicker">Internal review</p>
          <h1>Term results</h1>
        </div>
        <Link className="btn-secondary" to="/division-results">
          Division results
        </Link>
      </header>
      <p>Combine exam scores for the final term report. Individual exams keep their original percentages.</p>
      <section className="settings-box grid gap-3 sm:grid-cols-3">
        <Picker label="Division" query={divisions} value={division} change={setDivision} />
        <Picker
          label="Academic year"
          query={years}
          value={year}
          change={(id) => {
            setYear(id);
            setTerm("");
          }}
        />
        <Picker label="Term" query={terms} value={term} change={setTerm} disabled={!year} />
      </section>
      {division && term && (
        <Workspace key={division + term} scope={[...scope, division, term]} {...{ division, term, title }} />
      )}
    </main>
  );
}
export default function TermResults() {
  const { user, role, roles } = useAuth();
  if (!(roles?.length ? roles : [role]).some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  const id = user?.id ?? user?.email;
  return <Directory key={id} scope={["term-results", id]} />;
}
