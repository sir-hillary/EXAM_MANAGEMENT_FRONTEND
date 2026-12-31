import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartColumn, ChevronRight } from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import Dialog from "../../../components/ui/Dialog";
import { Notice } from "../../examinations/templates/TemplateExaminers";
import { analyticsFor } from "../../../api/performanceAnalytics.api";
import ClassSheet from "./ClassSheet";
import ExamComparison from "./ExamComparison";

function Bars({ title, items }) {
  return (
    <section className="settings-box space-y-3">
      <h3 className="font-semibold">{title}</h3>
      {items.map(({ id, label, value, detail, choose, active }) => {
        const Tag = choose ? "button" : "div";
        return (
          <Tag
            key={id}
            onClick={choose}
            aria-pressed={choose ? active : undefined}
            className={
              "block w-full rounded-xl p-2 text-left text-sm " +
              (active ? "bg-teal-50 ring-1 ring-teal-600" : choose ? "hover:bg-slate-50" : "")
            }
          >
            <span className="flex items-center gap-2 justify-between">
              <span>{label}</span>
              <strong className="shrink-0 inline-flex gap-1 items-center">
                {value == null ? "—" : value.toFixed(2) + "%"}
                {choose && <ChevronRight size={15} />}
              </strong>
            </span>
            <span className="block rounded-full h-2 bg-slate-100 my-1.5">
              <span className="block h-full bg-teal-600 rounded-full" style={{ width: (value ?? 0) + "%" }} />
            </span>
            <span className="text-xs text-slate-600">{detail}</span>
          </Tag>
        );
      })}
    </section>
  );
}
function Overview({ summary, openSheet }) {
  const [grade, setGrade] = useState(""),
    [room, setRoom] = useState(""),
    [code, setCode] = useState("");
  const rooms = summary.classes.filter((c) => !grade || c.grade_level_id === grade);
  const current =
    rooms.find((c) => c.class_id === room) ??
    summary.grades.find((g) => g.grade_level_id === grade) ??
    summary.overall;
  const metric = (row) => (code ? row.subjects.find((x) => x.code === code) : row);
  const stats = metric(current);
  const mean = (row) => metric(row).mean_percentage;
  const detail = (row) => row.learner_count + " learners";
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <label>
          Grade level
          <select
            className="input-field"
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              setRoom("");
            }}
          >
            <option value="">Entire division</option>
            {summary.grades.map((g) => (
              <option key={g.grade_level_id} value={g.grade_level_id}>
                {g.grade_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Class filter
          <select className="input-field" value={room} onChange={(e) => setRoom(e.target.value)}>
            <option value="">All classes</option>
            {rooms.map((c) => (
              <option key={c.class_id} value={c.class_id}>
                {c.grade_name} · {c.class_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Measure
          <select className="input-field" value={code} onChange={(e) => setCode(e.target.value)}>
            <option value="">Overall performance</option>
            {current.subjects.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-4">
        <div className="flex flex-wrap gap-2 justify-between">
          <strong>
            {current.class_name ?? current.grade_name ?? "Entire division"} · {stats.name ?? "Overall"}
          </strong>
          <span>{detail(current)}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Mean", stats.mean_percentage],
            ["Median", stats.median_percentage],
            ["Lowest", stats.lowest_percentage],
            ["Highest", stats.highest_percentage],
            ...(summary.points_enabled ? [["Mean points", stats.mean_points]] : []),
          ].map(([label, n]) => (
            <div key={label}>
              <dt className="text-xs text-slate-300">{label}</dt>
              <dd className="text-xl font-semibold">
                {n == null ? "—" : label === "Mean points" ? n : n.toFixed(2) + "%"}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {!current.learner_count && <p>No learner scores for this selection.</p>}
      {room && (
        <button className="btn-secondary" onClick={() => openSheet(room)}>
          Open class sheet
        </button>
      )}
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <Bars
          title="Grade distribution"
          items={stats.distribution.map((b) => ({
            id: b.grade,
            label: [b.grade, b.label].filter(Boolean).join(" · "),
            value: b.share_percentage,
            detail: b.count + " learners",
          }))}
        />
        <Bars
          title="Subject means"
          items={current.subjects.map((s) => ({
            id: s.code,
            label: s.name,
            value: s.mean_percentage,
            detail: s.median_percentage == null ? "No scores" : "Median " + s.median_percentage + "%",
            active: code === s.code,
            choose: () => setCode(code === s.code ? "" : s.code),
          }))}
        />
        <Bars
          title="Grade levels · division"
          items={summary.grades.map((g) => ({
            id: g.grade_level_id,
            label: g.grade_name,
            value: mean(g),
            detail: detail(g),
            active: g.grade_level_id === grade,
            choose: () => {
              setGrade(grade === g.grade_level_id ? "" : g.grade_level_id);
              setRoom("");
            },
          }))}
        />
        <Bars
          title="Class means"
          items={rooms.map((c) => ({
            id: c.class_id,
            label: c.grade_name + " · " + c.class_name,
            value: mean(c),
            detail: detail(c),
            active: room === c.class_id,
            choose: () => setRoom(room === c.class_id ? "" : c.class_id),
          }))}
        />
      </div>
    </>
  );
}
function Workspace({ result, historical, account, initialRoom, close }) {
  const api = analyticsFor(result, historical);
  const scope = ["performance-analytics", account, api.path, result.version, historical];
  const [tab, show] = useState("Overview"),
    [room, choose] = useState(initialRoom || result.snapshot.learners[0]?.class_id);
  const query = useQuery({
    queryKey: [...scope, "summary"],
    queryFn: ({ signal }) => api.summary(signal),
    retry: false,
    gcTime: 0,
  });
  const tabs = ["Overview", "Class sheet", ...(api.exam && !historical ? ["Compare exams"] : [])];
  return (
    <Dialog
      fullscreen
      title="Performance analytics"
      description={
        result.snapshot.title + " · " + (historical ? "Historical" : "Current") + " · v" + result.version
      }
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close analytics
        </button>
      }
    >
      <div className="mx-auto max-w-7xl space-y-4 wrap-anywhere">
        <Notice query={query} />
        {query.isSuccess && (
          <>
            <div className="flex gap-2 flex-wrap">
              {tabs.map((label) => (
                <button
                  key={label}
                  aria-pressed={tab === label}
                  className={tab === label ? "btn-primary" : "btn-secondary"}
                  onClick={() => show(label)}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === "Overview" && (
              <Overview
                summary={query.data}
                openSheet={(id) => {
                  choose(id);
                  show("Class sheet");
                }}
              />
            )}
            {tab === "Class sheet" && (
              <ClassSheet
                {...{ api, scope, room, choose, historical }}
                title={result.snapshot.title}
                rooms={query.data.classes}
              />
            )}
            {tab === "Compare exams" && (
              <ExamComparison {...{ api, scope }} summary={query.data} learners={result.snapshot.learners} />
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
export default function Analytics(props) {
  const [open, toggle] = useState(false);
  const { user, roles, role } = useAuth();
  if (!(roles?.length ? roles : [role]).some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  return (
    <>
      <button className="btn-secondary inline-flex items-center gap-2" onClick={() => toggle(true)}>
        <ChartColumn size={17} />
        Performance analytics
      </button>
      {open && <Workspace {...props} account={user?.id ?? user?.email} close={() => toggle(false)} />}
    </>
  );
}
