import { useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Notice } from "../../examinations/templates/TemplateExaminers";
const printCSS = `
@page{size:A4 landscape;margin:10mm}
body{font:9pt system-ui;color:#142e44;margin:0}
table{width:100%;border-collapse:collapse;table-layout:fixed}
thead{display:table-header-group}tr{break-inside:avoid}
th,td{text-align:center;border:1px solid #9caaba;padding:1.4mm;overflow-wrap:anywhere}
th:first-child{width:35mm;text-align:left}th{background:#eff6fa}
section+section{break-before:page}
`;
function Grid({ data, subjects, rows }) {
  return (
    <table className="text-sm text-center whitespace-nowrap min-w-full">
      <thead className="sticky top-0 bg-slate-100 z-10">
        <tr>
          <th className="text-left px-3">Learner</th>
          {subjects.map((s) => (
            <th className="p-3" key={s.code}>
              {s.name}
            </th>
          ))}
          <th className="px-3">Total / {rows[0]?.maximum_marks}</th>
          <th className="px-3">Mean</th>
          <th className="px-3">Grade</th>
          {data.points_enabled && <th className="px-3">Points</th>}
          <th className="px-3">Class rank</th>
          <th className="px-3">Grade rank</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.learner_id} className="border-b">
            <th scope="row" className="text-left p-3 sticky left-0 bg-white">
              {l.first_name} {l.last_name}
              <br />
              <small>{l.admission_number}</small>
            </th>
            {subjects.map((s) => {
              const x = l.subjects.find((v) => v.code === s.code);
              return (
                <td key={s.code}>
                  {x.percentage}% · {x.grade}
                </td>
              );
            })}
            <td>{l.total_marks}</td>
            <td>{l.mean_percentage}%</td>
            <td>{l.grade}</td>
            {data.points_enabled && <td>{l.total_points}</td>}
            <td>{l.class_rank}</td>
            <td>{l.grade_rank}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Loaded({ data, title, historical }) {
  const [search, setSearch] = useState(""),
    [frame, setFrame] = useState(null),
    [failed, fail] = useState(false);
  const rows = data.learners.filter((l) =>
    (l.first_name + " " + l.last_name + " " + l.admission_number)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const subjects = data.summary.subjects;
  const groups = Array.from({ length: Math.ceil(subjects.length / 7) }, (_, i) =>
    subjects.slice(i * 7, i * 7 + 7),
  );
  if (!data.learners.length) return <p>No learners in this class.</p>;
  return (
    <>
      <div className="flex items-end flex-wrap justify-between gap-3">
        <label className="grow">
          Search class sheet
          <input
            className="input-field"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or admission number"
          />
        </label>
        <button
          className="btn-primary"
          disabled={!frame?.contentDocument}
          onClick={() => {
            try {
              frame.contentWindow.print();
            } catch {
              fail(true);
            }
          }}
        >
          Print whole class ({data.learners.length})
        </button>
      </div>
      {failed && <p role="alert">Printing unavailable. Try a desktop browser.</p>}
      <p className="text-sm text-slate-600">
        Class mean {data.summary.mean_percentage}% · Showing {rows.length} of {data.learners.length}. Printing
        includes all learners and preserves the original ranks. Choose Save as PDF for a copy.
      </p>
      {!rows.length ? (
        <p>No learners match this search.</p>
      ) : (
        <>
          <div
            className="hidden md:block max-h-[62dvh] overflow-auto rounded-xl border"
            role="region"
            tabIndex={0}
            aria-label="Class performance sheet"
          >
            <Grid {...{ data, subjects, rows }} />
          </div>
          <div className="md:hidden space-y-3">
            {rows.map((l) => (
              <details className="settings-box" key={l.learner_id}>
                <summary className="cursor-pointer">
                  <strong>
                    {l.first_name} {l.last_name} · {l.mean_percentage}% · {l.grade}
                  </strong>
                  <span className="block text-sm">
                    {l.admission_number} · Class #{l.class_rank} · Grade #{l.grade_rank}
                  </span>
                </summary>
                <p className="py-3">
                  Total {l.total_marks} / {l.maximum_marks}
                  {data.points_enabled && " · " + l.total_points + " points"}
                </p>
                {l.subjects.map((x) => (
                  <p key={x.code} className="flex justify-between gap-3 border-t py-2">
                    <span>{subjects.find((s) => s.code === x.code).name}</span>
                    <b>
                      {x.percentage}% · {x.grade}
                    </b>
                  </p>
                ))}
              </details>
            ))}
          </div>
        </>
      )}
      <iframe
        aria-hidden="true"
        tabIndex={-1}
        title="Printable class sheet"
        sandbox="allow-same-origin allow-modals"
        className="fixed h-px w-px pointer-events-none opacity-0"
        ref={setFrame}
      />
      {frame?.contentDocument?.body &&
        createPortal(
          <>
            <style>{printCSS}</style>
            {groups.map((items, i) => (
              <section key={i}>
                <h2>
                  {title} · {data.grade_name} · {data.class_name}
                </h2>
                <p>
                  {historical ? "Historical" : "Internal review"} · Result v{data.result.version} · Calculated{" "}
                  {data.result.calculated_at.slice(0, 10)} · {data.learners.length} learners · Mean{" "}
                  {data.summary.mean_percentage}% · Subject group {i + 1} of {groups.length}
                </p>
                <Grid data={data} rows={data.learners} subjects={items} />
              </section>
            ))}
          </>,
          frame.contentDocument.body,
        )}
    </>
  );
}
export default function ClassSheet({ api, scope, room, choose, rooms, title, historical }) {
  const q = useQuery({
    queryKey: [...scope, "sheet", room],
    queryFn: ({ signal }) => api.sheet(room, signal),
    enabled: !!room,
    retry: false,
    gcTime: 0,
  });
  return (
    <>
      <label className="block">
        Sheet class
        <select className="input-field" value={room} onChange={(e) => choose(e.target.value)}>
          {rooms.map((c) => (
            <option key={c.class_id} value={c.class_id}>
              {c.grade_name} · {c.class_name}
            </option>
          ))}
        </select>
      </label>
      <Notice query={q} />
      {q.isSuccess && <Loaded key={room} data={q.data} {...{ title, historical }} />}
    </>
  );
}
