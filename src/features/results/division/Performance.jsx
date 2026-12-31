import Analytics from "./Analytics";
import { useState } from "react";
import { Maximize2, ChevronRight } from "lucide-react";
import Dialog from "../../../components/ui/Dialog";
import ReportCards from "./ReportCards";
import Score from "../Score";

const number = (value) => (value == null ? "—" : value.toFixed(2));
const name = (row) => row.first_name + " " + row.last_name;
function Learner({ row, snapshot, close, preview }) {
  return (
    <Dialog
      title={name(row)}
      description={row.admission_number + " · " + snapshot.title}
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close
        </button>
      }
    >
      <div className="exam-summary">
        <div>
          <strong>{number(row.mean_percentage)}%</strong>Mean · {row.band.code}
        </div>
        <div>
          <strong>#{row.class_rank}</strong>Class
        </div>
        <div>
          <strong>#{row.grade_rank}</strong>Grade
        </div>
      </div>
      <p>
        Total {number(row.total_marks)} / {row.maximum_marks}
        {snapshot.points_enabled && " · " + row.total_points + " points"}
      </p>
      <button className="btn-primary" onClick={preview}>Preview report card</button>
      {row.subjects.map((s) => {
        const definition = snapshot.subjects.find((x) => x.code === s.code);
        return (
          <section className="border-t pt-3 space-y-2" key={s.code}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {s.name} · {s.band.code}
                {snapshot.points_enabled && " · " + s.band.grade_points + " pts"}
              </strong>
              <Score value={s.percentage} />
            </div>
            <p className="exam-kicker">{s.mode.replaceAll("_", " ")}</p>
            {s.sources.map((source) => {
              if (s.mode === "TERM_WEIGHTED") {
                const exam = snapshot.sources.find((e) => e.examination_id === source.examination_id);
                return (
                  <div key={source.examination_id} className="rounded-lg bg-slate-50 p-3 text-sm">
                    <strong>{exam?.title} · v{source.version}</strong>
                    <p>{number(source.percentage)}% × {source.weight_percentage}% weight</p>
                    <p>Term contribution · {number(source.contribution)} percentage points</p>
                  </div>
                );
              }
              const parts = definition.components.filter((c) => source.subject_ids.includes(c.subject_id));
              return (
                <p
                  key={source.paper_id}
                  className="flex flex-wrap justify-between gap-2 text-sm text-slate-700"
                >
                  <span>
                    {parts.map((c) => c.subject_name).join(" + ")}
                    {s.mode === "WEIGHTED" && " · " + parts[0].weight_percentage + "% weight"}
                  </span>
                  <strong>
                    {source.assessment_outcome === "ABSENT" && "Absent · "}
                    {source.marks_obtained} / {source.maximum_marks}
                  </strong>
                </p>
              );
            })}
          </section>
        );
      })}
      <p className="text-xs text-slate-600">
        Grades and ranks use unrounded scores. Displayed percentages are rounded.
      </p>
    </Dialog>
  );
}

function Grid({ rows, subjects, points, rooms, open, wide }) {
  return (
    <div
      className={
        (wide ? "block max-h-[70dvh]" : "hidden md:block max-h-[60dvh]") +
        " overflow-auto rounded-xl border border-slate-200"
      }
      role="region"
      aria-label="Performance table"
      tabIndex={0}
    >
      <table className="w-full text-sm text-right tabular-nums border-separate border-spacing-0">
        <thead className="sticky top-0 z-10 bg-[#102d4b] text-white">
          <tr>
            <th scope="col" className="sticky left-0 text-left p-3 bg-[#102d4b]">
              Learner
            </th>
            {subjects.map((s) => (
              <th scope="col" key={s.code} className="px-3 min-w-28" title={s.name}>
                {s.name} %
              </th>
            ))}
            {["Total", "Mean", "Level", ...(points ? ["Points"] : []), "Class rank", "Grade rank"].map(
              (h) => (
                <th scope="col" key={h} className="whitespace-nowrap px-3">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.learner_id} className="odd:bg-white even:bg-slate-50 hover:bg-teal-50">
              <th scope="row" className="sticky left-0 bg-inherit text-left px-3 min-w-36 max-w-56">
                <button className="text-teal-800 py-2 text-left" onClick={() => open(row)}>
                  {name(row)}
                  <span className="block text-xs font-normal text-slate-600">
                    {row.admission_number} · {rooms.get(row.class_id)}
                  </span>
                </button>
              </th>
              {row.subjects.map((s) => (
                <td className="px-3" key={s.code}>
                  {number(s.percentage)}{" "}
                  <span className="block text-xs text-slate-600">
                    {s.band.code}
                    {points && " · " + s.band.grade_points + " pts"}
                  </span>
                </td>
              ))}
              <td className="px-3 whitespace-nowrap">
                {number(row.total_marks)}/{row.maximum_marks}
              </td>
              <td className="px-3 font-bold text-teal-800">{number(row.mean_percentage)}%</td>
              <td className="px-3">{row.band.code}</td>
              {points && <td className="px-3">{row.total_points}</td>}
              <td className="px-3">{row.class_rank}</td>
              <td className="px-3">{row.grade_rank}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Performance({ result, historical }) {
  const { snapshot: s, version, calculated_at } = result;
  const grades = new Map(s.classes.map((c) => [c.grade_level_id, c.grade_name]));
  const rooms = new Map(s.classes.map((c) => [c.class_id, c.class_name]));
  const [grade, setGrade] = useState(s.learners[0]?.grade_level_id || s.classes[0]?.grade_level_id);
  const [room, setRoom] = useState(""),
    [search, setSearch] = useState(""),
    [metric, setMetric] = useState(""),
    [sort, setSort] = useState("rank");
  const [report, preview] = useState(null);
  const [selected, open] = useState(null),
    [wide, expand] = useState(false),
    [page, setPage] = useState(1);
  const classes = s.classes.filter((c) => c.grade_level_id === grade);
  const cohort = s.learners.filter((l) => l.grade_level_id === grade);
  const score = (row) =>
    metric ? row.subjects.find((x) => x.code === metric).percentage : row.mean_percentage;
  const rows = cohort
    .filter(
      (l) =>
        (!room || l.class_id === room) &&
        (name(l) + " " + l.admission_number).toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => {
      if (sort === "name") return name(a).localeCompare(name(b));
      if (sort === "score") return score(b) - score(a) || a.grade_rank - b.grade_rank;
      if (sort === "points") return b.total_points - a.total_points || a.grade_rank - b.grade_rank;
      return a.grade_rank - b.grade_rank;
    });
  const pageSize = 40,
    shown = rows.slice((page - 1) * pageSize, page * pageSize);
  const selectRoom = (id) => {
    setRoom(id);
    setPage(1);
  };
  const points = s.level === "JUNIOR_SCHOOL" && s.points_enabled;
  const content = (
    <div className="space-y-4 min-w-0">
      <div className="grid gap-3 sm:grid-cols-3 text-sm font-semibold">
        <label>
          Grade
          <select
            className="input-field"
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              selectRoom("");
              setSearch("");
            }}
          >
            {Array.from(grades, ([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Class or stream
          <select className="input-field" value={room} onChange={(e) => selectRoom(e.target.value)}>
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.class_id} value={c.class_id}>
                {c.class_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Compare by
          <select
            className="input-field"
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Overall mean</option>
            {s.subjects.map((subject) => (
              <option key={subject.code} value={subject.code}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {classes.map((c) => {
          const members = cohort.filter((l) => l.class_id === c.class_id);
          const avg = members.length ? members.reduce((n, l) => n + score(l), 0) / members.length : null;
          return (
            <button
              key={c.class_id}
              aria-pressed={room === c.class_id}
              onClick={() => selectRoom(room === c.class_id ? "" : c.class_id)}
              className={
                "rounded-xl border p-3 text-left " +
                (room === c.class_id ? "border-teal-600 bg-teal-50" : "border-slate-200 bg-slate-50")
              }
            >
              <span className="flex justify-between gap-2">
                <strong>{c.class_name}</strong>
                <strong>{avg == null ? "—" : number(avg) + "%"}</strong>
              </span>
              <span className="block text-xs text-slate-600">{members.length} learners</span>
              <span className="mt-2 block h-2 rounded-full bg-slate-200">
                <span className="block h-full rounded-full bg-teal-600" style={{ width: (avg || 0) + "%" }} />
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-600">
        Class comparisons average displayed scores for the full class. Filtering keeps the original ranks.
      </p>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="grow text-sm">
          Find learner
          <input
            type="search"
            className="input-field"
            value={search}
            placeholder="Name or admission number"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="text-sm">
          Sort by
          <select
            className="input-field"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="rank">Grade rank</option>
            <option value="name">Learner name</option>
            <option value="score">Selected score</option>
            {points && <option value="points">Total points</option>}
          </select>
        </label>
        <button className="btn-primary" disabled={!cohort.length}
          onClick={() => preview({ classId: room || cohort[0].class_id })}>
          Class report cards
        </button>
        {!wide && (
          <button className="btn-secondary inline-flex items-center gap-2" onClick={() => expand(true)}>
            <Maximize2 size={16} />
            Fullscreen
          </button>
        )}
      </div>
      {!rows.length ? (
        <p>No learners match this selection.</p>
      ) : (
        <>
          <Grid rows={shown} subjects={s.subjects} rooms={rooms} points={points} wide={wide} open={open} />
          {!wide && (
            <div className="space-y-2 md:hidden">
              {shown.map((l) => (
                <button
                  key={l.learner_id}
                  className="block w-full rounded-xl bg-slate-50 p-3 text-left space-y-1"
                  onClick={() => open(l)}
                >
                  <span className="flex justify-between">
                    <strong>{name(l)}</strong>
                    <ChevronRight size={18} />
                  </span>
                  <span className="block text-xs">
                    {l.admission_number} · {rooms.get(l.class_id)}
                  </span>
                  <span className="block font-semibold text-teal-800">
                    {number(l.mean_percentage)}% · {l.band.code} · {number(l.total_marks)}/{l.maximum_marks}
                    {points && " · " + l.total_points + " pts"}
                  </span>
                  {metric && (
                    <span className="block">
                      {metric} · {number(score(l))}%
                    </span>
                  )}
                  <span className="block text-sm">
                    Class #{l.class_rank} · Grade #{l.grade_rank}
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between text-sm gap-2">
            <span>
              {(page - 1) * pageSize + 1}–{(page - 1) * pageSize + shown.length} of {rows.length}
            </span>
            {rows.length > pageSize && (
              <>
                <button disabled={page === 1} className="btn-secondary" onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <button
                  className="btn-secondary"
                  disabled={page * pageSize >= rows.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
  const title = (historical ? "Historical" : "Current") + " results · Version " + version;
  return (
    <section className="settings-box space-y-4">
      <h2>{title}</h2>
      <Analytics result={result} historical={historical} initialRoom={room} />
      <p className="text-sm">
        {new Date(calculated_at).toLocaleString()} · {s.level.replaceAll("_", " ")} · {s.subjects.length}{" "}
        subjects
      </p>
      {wide ? (
        <Dialog
          fullscreen
          title={s.title + " · " + title}
          headerAction={
            <button className="btn-secondary" onClick={() => expand(false)}>
              Exit fullscreen
            </button>
          }
          onClose={() => expand(false)}
        >
          {content}
        </Dialog>
      ) : (
        content
      )}
      {selected && (
        <Learner row={selected} snapshot={s} close={() => open(null)}
          preview={() => preview({ classId: selected.class_id, learnerId: selected.learner_id })} />
      )}
      {report && (
        <ReportCards result={result} historical={historical} initial={report}
          classes={classes} close={() => preview(null)} />
      )}
    </section>
  );
}
