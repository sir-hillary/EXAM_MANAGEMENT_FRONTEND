import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import Dialog from "../../../components/ui/Dialog";
import { loadReportCards } from "../../../api/reportCards.api";
import { useAuth } from "../../../context/AuthContext";
import paperCSS from "./reportPaper";

const score = (value) => value.toFixed(2);
function Paper({ report: r, card: c, selected }) {
  const b = r.branding;
  return (
    <article
      className={selected ? "selected" : ""}
      style={{ "--primary": b.primary_color, "--accent": b.accent_color ?? b.primary_color }}
    >
      <header>
        <small>
          {b.division_name} · {b.academic_year_name} · {b.term_name}
        </small>
        {b.school_name && <h1>{b.school_name}</h1>}
        {b.motto && <em>{b.motto}</em>}
        <h2>
          {b.heading} · {r.title}
        </h2>
      </header>
      {!r.current && <p className="old">Historical result · No longer current</p>}
      <section>
        <strong>
          {c.first_name} {c.last_name}
        </strong>
        <span>Adm. {c.admission_number}</span>
        <span>
          {r.grade_name} · {r.class_name}
        </span>
      </section>
      {r.exams.length > 0 && (
        <p>Exam weights · {r.exams.map((e) => e.title + " " + e.weight_percentage + "%").join(" / ")}</p>
      )}
      <table>
        <thead>
          <tr>
            <th>Subject</th>
            <th>Score</th>
            <th>Grade</th>
            {r.points_enabled && <th>Points</th>}
            <th>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {c.subjects.map((s) => (
            <tr key={s.code}>
              <th scope="row">
                {s.name}
                {s.sources.map(
                  (x, i) =>
                    x.marks_obtained != null && (
                      <small key={i}>
                        {s.mode !== "INDIVIDUAL" &&
                          x.components
                            .map(
                              (a) => a.name + (a.weight_percentage ? " (" + a.weight_percentage + "%)" : ""),
                            )
                            .join(" + ")}{" "}
                        {x.assessment_outcome === "ABSENT" && "Absent · "}
                        {x.marks_obtained} / {x.maximum_marks}
                      </small>
                    ),
                )}
              </th>
              <td>{score(s.percentage)}%</td>
              <td>{s.grade}</td>
              {r.points_enabled && <td>{s.points}</td>}
              <td>{s.remarks ?? s.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <aside>
        <span>
          Total{" "}
          <b>
            {score(c.total_marks)} / {c.maximum_marks}
          </b>
        </span>
        <span>
          Mean{" "}
          <b>
            {score(c.mean_percentage)}% · {c.grade}
          </b>
        </span>
        {r.points_enabled && (
          <span>
            Points <b>{c.total_points}</b>
          </span>
        )}
      </aside>
      <section>
        <span>
          Class position{" "}
          <b>
            {c.class_rank} / {r.class_size}
          </b>
        </span>
        <span>
          Grade position{" "}
          <b>
            {c.grade_rank} / {r.grade_size}
          </b>
        </span>
      </section>
      <p>{c.remarks ?? c.label}</p>
      <footer>
        {b.signatories.map((s, i) => (
          <div key={i}>
            {s.name}
            <small>{s.title}</small>
          </div>
        ))}
      </footer>
      <p>{b.footer}</p>
      <small>
        {r.publication_id ? "Published report" : "Internal review"} · Result v{r.version}
        {r.plan_version && " · Plan v" + r.plan_version} · Calculated {r.calculated_at.slice(0, 10)} UTC
      </small>
    </article>
  );
}

export function Preview({ data }) {
  const [frame, setFrame] = useState(null),
    [index, select] = useState(0),
    [scale, setScale] = useState(1),
    [fit, setFit] = useState(true),
    [failed, setFailed] = useState(false);
  const count = data.cards.length;
  useEffect(() => {
    frame?.contentDocument?.scrollingElement?.scrollTo?.(0, 0);
  }, [frame, index]);
  useEffect(() => {
    if (!frame) return;
    const resize = () => {
      setScale(Math.min(1, (frame.clientWidth || 794) / 794));
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame]);
  function print() {
    try {
      frame.contentWindow.print();
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 sticky bottom-0 bg-white py-2 z-10">
        <button className="btn-secondary" onClick={() => setFit(!fit)}>
          {fit ? "Actual size" : "Fit width"}
        </button>
        <button
          className="btn-primary inline-flex items-center gap-2"
          disabled={!frame?.contentDocument}
          onClick={print}
        >
          <Printer size={17} />
          {count === 1 ? "Print card" : "Print all " + count + " cards"}
        </button>
      </div>
      {failed && <p role="alert">Printing is unavailable in this browser. Try a desktop browser.</p>}
      {count > 1 && (
        <div className="flex items-center gap-2">
          <button className="btn-secondary" disabled={!index} onClick={() => select(index - 1)}>
            Previous
          </button>
          <select
            aria-label="Preview learner"
            className="input-field min-w-0 flex-1"
            value={index}
            onChange={(e) => select(Number(e.target.value))}
          >
            {data.cards.map((c, i) => (
              <option key={c.learner_id} value={i}>
                {i + 1}/{count} · {c.first_name} {c.last_name} · {c.admission_number}
              </option>
            ))}
          </select>
          <button className="btn-secondary" disabled={index === count - 1} onClick={() => select(index + 1)}>
            Next
          </button>
        </div>
      )}
      <p className="text-sm text-slate-600">
        A4 portrait · Choose Save as PDF in the print dialog to download.{" "}
        {count > 1 && "Printing includes the entire class."}
      </p>
      <iframe
        title="A4 report preview"
        ref={setFrame}
        sandbox="allow-same-origin allow-modals"
        className="w-full h-[68dvh] rounded-xl border bg-slate-100"
      />
      {frame?.contentDocument?.body &&
        createPortal(
          <>
            <style>{paperCSS + (fit ? "@media screen{article{zoom:"+scale+"}}" : "")}</style>
            {data.cards.map((c, i) => (
              <Paper key={c.learner_id} report={data} card={c} selected={index === i} />
            ))}
          </>,
          frame.contentDocument.body,
        )}
    </>
  );
}

function Workspace({ result, historical, initial, classes, close, account }) {
  const [room, setRoom] = useState(initial.classId),
    [learner, setLearner] = useState(initial.learnerId ?? "");
  const s = result.snapshot;
  const members = s.learners.filter((l) => l.class_id === room);
  const q = useQuery({
    queryKey: ["report-cards", account, result.source_token, result.version, historical, room, learner],
    queryFn: ({ signal }) => loadReportCards(result, historical, room, learner, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <Dialog
      fullscreen
      title="Report cards"
      description={s.title + " · Result v" + result.version + (historical ? " · Version history" : "")}
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close preview
        </button>
      }
    >
      <div className="mx-auto max-w-5xl space-y-3">
        <div className="grid sm:grid-cols-2 gap-2">
          <label>
            Report class
            <select
              className="input-field"
              value={room}
              onChange={(e) => {
                setRoom(e.target.value);
                setLearner("");
              }}
            >
              {classes.map((c) => (
                <option
                  key={c.class_id}
                  value={c.class_id}
                  disabled={!s.learners.some((l) => l.class_id === c.class_id)}
                >
                  {c.grade_name} · {c.class_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Print selection
            <select className="input-field" value={learner} onChange={(e) => setLearner(e.target.value)}>
              <option value="">Whole class ({members.length})</option>
              {members.map((l) => (
                <option key={l.learner_id} value={l.learner_id}>
                  {l.first_name} {l.last_name} · {l.admission_number}
                </option>
              ))}
            </select>
          </label>
        </div>
        {q.isFetching ? (
          <p role="status">Preparing report cards…</p>
        ) : q.isError ? (
          <p role="alert">
            {q.error.message}{" "}
            <button className="btn-secondary" onClick={() => q.refetch()}>
              Retry
            </button>
          </p>
        ) : (
          q.data && <Preview key={room + learner} data={q.data} />
        )}
      </div>
    </Dialog>
  );
}
export default function ReportCards(props) {
  const { role, roles, user } = useAuth();
  if (!(roles?.length ? roles : [role]).some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  return <Workspace {...props} account={user?.id ?? user?.email} />;
}
