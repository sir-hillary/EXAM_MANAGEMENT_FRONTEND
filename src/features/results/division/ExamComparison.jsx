import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Pagination from "../../../components/ui/Pagination";
import { Notice } from "../../examinations/templates/TemplateExaminers";

const percent = (n) => (n == null ? "—" : n + "%");
const delta = (n) => (n == null ? "No baseline" : (n > 0 ? "+" : "") + n + " pp");
function Series({ items, exams }) {
  return (
    <div className="space-y-2 mt-3">
      {items.map((item, i) => (
        <div key={exams[i].examination_id}>
          <div className="flex justify-between flex-wrap text-sm gap-1">
            <span>
              {exams[i].title} · v{exams[i].version}
            </span>
            <strong>
              {item
                ? percent(item.percentage) +
                  (item.grade ? " · " + item.grade : "") +
                  (i ? " · " + delta(item.change_pp) : "")
                : "Not in roster"}
            </strong>
          </div>
          {item && (
            <div className="rounded-full h-2 bg-slate-100">
              <div
                className={"h-full rounded-full " + (i ? "bg-teal-600" : "bg-indigo-500")}
                style={{ width: item.percentage + "%" }}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
function Results({ api, scope, ids, filters, subjects }) {
  const [page, setPage] = useState(1),
    [code, setCode] = useState("");
  const q = useQuery({
    queryKey: [...scope, "trend", ids, filters, page],
    queryFn: ({ signal }) => api.compare(ids, filters, page, signal),
    retry: false,
    gcTime: 0,
  });
  if (!q.isSuccess) return <Notice query={q} />;
  const {
    data: { exams, comparisons, learners },
    meta,
  } = q.data;
  const select = (row) => (code ? row.subjects.find((s) => s.code === code) : row);
  return (
    <>
      <label className="block">
        Compare scores
        <select className="input-field" value={code} onChange={(e) => setCode(e.target.value)}>
          <option value="">Overall mean</option>
          {subjects.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-slate-600">
        Changes are in percentage points (pp) from {exams[0].title}. Each pair uses learners present in both
        exams. Missing participation stays blank.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {comparisons.map((c, i) => {
          const row = select(c);
          return (
            <section key={c.examination_id} className="settings-box space-y-2">
              <h3 className="font-semibold">
                {exams[i + 1].title} · {c.matched} matched
              </h3>
              {c.matched ? (
                <Series
                  exams={[exams[0], exams[i + 1]]}
                  items={[
                    { percentage: row.baseline_mean },
                    { percentage: row.comparison_mean, change_pp: row.change_pp },
                  ]}
                />
              ) : (
                <p>No shared learners.</p>
              )}
              {!code && (
                <p className="text-sm">
                  {c.improved} improved · {c.unchanged} unchanged · {c.declined} declined
                </p>
              )}
              <p className="text-xs text-slate-600">
                {c.baseline_only} baseline only · {c.comparison_only} comparison only
              </p>
            </section>
          );
        })}
      </div>
      <h3 className="font-semibold">Learner trends</h3>
      {!learners.length && <p>No learners in this selection.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {learners.map((l) => (
          <article key={l.learner_id} className="settings-box">
            <strong>
              {l.first_name} {l.last_name}
            </strong>{" "}
            · {l.admission_number}
            <Series
              exams={exams}
              items={l.scores.map((x) => x && (code ? select(x) : { ...x, percentage: x.mean_percentage }))}
            />
          </article>
        ))}
      </div>
      <Pagination {...{ meta, page, setPage }} />
    </>
  );
}
export default function ExamComparison({ api, scope, summary, learners }) {
  const [ids, set] = useState([]),
    [filter, choose] = useState(""),
    [learner, focus] = useState(""),
    [confirmed, run] = useState(false);
  const choices = useQuery({
    queryKey: [...scope, "choices"],
    queryFn: api.choices,
    retry: false,
    gcTime: 0,
  });
  const [key, id] = filter.split(":");
  const filters = filter ? { [key]: id } : {};
  if (learner) filters.learner_id = learner;
  return (
    <>
      <p>
        <strong>Baseline · {summary.result.title}</strong> · Select up to five active exams in comparison
        order. Only compatible, current results can be compared.
      </p>
      <Notice query={choices} />
      {choices.isSuccess && !choices.data.length && (
        <p>No other active exams with this division, academic year and grading configuration.</p>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {choices.data?.map((e) => {
          const eid = e.examination_id,
            active = ids.includes(eid);
          return (
            <button
              key={eid}
              aria-pressed={active}
              disabled={!active && ids.length >= 5}
              className={active ? "btn-primary" : "btn-secondary"}
              onClick={() => {
                run(false);
                set(active ? ids.filter((v) => v !== eid) : [...ids, eid]);
              }}
            >
              {active && "#" + (ids.indexOf(eid) + 1) + " · "}
              {e.title} · {e.starts_on}
            </button>
          );
        })}
      </div>
      <label className="block">
        Compare group
        <select
          className="input-field"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            focus("");
            run(false);
          }}
        >
          <option value="">Entire division</option>
          {summary.grades.map((g) => (
            <option key={g.grade_level_id} value={"grade_level_id:" + g.grade_level_id}>
              {g.grade_name}
            </option>
          ))}
          {summary.classes.map((c) => (
            <option key={c.class_id} value={"class_id:" + c.class_id}>
              {c.grade_name} · {c.class_name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Learner trends
        <select
          className="input-field"
          value={learner}
          onChange={(e) => {
            focus(e.target.value);
            run(false);
          }}
        >
          <option value="">All participants</option>
          {learners
            .filter((l) => !filter || l[key] === id)
            .map((l) => (
              <option key={l.learner_id} value={l.learner_id}>
                {l.first_name} {l.last_name} · {l.admission_number}
              </option>
            ))}
        </select>
      </label>
      {learner && (
        <p className="text-sm">
          This filters the learner cards only. Group averages still include all matched learners.
        </p>
      )}
      <button className="btn-primary" disabled={!ids.length || confirmed} onClick={() => run(true)}>
        Run comparison
      </button>
      {confirmed && <Results {...{ api, scope, ids, filters }} subjects={summary.overall.subjects} />}
    </>
  );
}
