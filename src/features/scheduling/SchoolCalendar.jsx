import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { schedulingApi } from "../../api/scheduling.api";
import {
  fetchAllPages,
  formatSessionTimestamp,
  formatTimeRange,
  labelOrId,
  WEEKDAY_LABELS,
} from "./schedulingUtils";
import StatusBadge from "../../components/ui/StatusBadge";

const pad = (n) => String(n).padStart(2, "0");
const localDate = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const sessionDate = (s) => localDate(new Date(s.starts_at));

function Feedback({ query, name }) {
  if (query.isLoading) return <p role="status">Loading {name}…</p>;
  if (query.isError)
    return (
      <p role="alert">
        Could not load {name}.{" "}
        <button className="btn-secondary" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    );
  if (query.data?.complete === false)
    return (
      <p role="alert">
        Only the first {query.data.rows.length} {name} are shown.
      </p>
    );
  return null;
}

export default function SchoolCalendar({ labels, onSession }) {
  const today = localDate(new Date());
  const [day, select] = useState(today);
  const [id, choose] = useState("");
  const [year, month] = day.split("-").map(Number);
  const date = (n) => new Date(year, month - 1, n, 12);
  const lastDay = new Date(year, month, 0, 12);
  const count = lastDay.getDate();
  const offset = (date(1).getDay() + 6) % 7;
  // PostgreSQL filters by server date. Pad the query before grouping starts in browser time.
  const from = localDate(date(-1)),
    to = localDate(date(count + 2));
  const sessions = useQuery({
    queryKey: ["scheduling", "sessions", "month", from, to],
    queryFn: () =>
      fetchAllPages((params) => schedulingApi.sessions({ ...params, date_from: from, date_to: to })),
  });
  const timetables = useQuery({
    queryKey: ["scheduling", "timetables", "calendar"],
    queryFn: () => fetchAllPages((params) => schedulingApi.timetables(params)),
  });
  const detail = useQuery({
    queryKey: ["scheduling", "timetable", id],
    enabled: !!id,
    queryFn: () => schedulingApi.timetable(id),
  });
  const timetable = detail.isSuccess ? detail.data : null;
  const examsByDate = new Map();
  for (const session of sessions.data?.rows ?? []) {
    const key = sessionDate(session);
    if (!examsByDate.has(key)) examsByDate.set(key, []);
    examsByDate.get(key).push(session);
  }
  const days = Array.from({ length: count }, (_, index) => {
    const d = date(index + 1),
      key = localDate(d);
    const active =
      timetable &&
      key >= timetable.effective_from &&
      (!timetable.effective_to || key <= timetable.effective_to);
    return {
      key,
      d,
      active,
      exams: (examsByDate.get(key) ?? []).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
      lessons: active
        ? (timetable.entries ?? [])
            .filter((e) => e.day_of_week === (d.getDay() || 7))
            .sort((a, b) => a.start_time.localeCompare(b.start_time))
        : [],
    };
  });
  const selected = days.find((item) => item.key === day);
  const shift = (n) => select(localDate(new Date(year, month - 1 + n, 1, 12)));
  return (
    <div className="space-y-4">
      <section className="schedule-panel space-y-3">
        <label className="block text-sm font-semibold">
          Weekly timetable overlay
          <select className="input-field mt-1" value={id} onChange={(e) => choose(e.target.value)}>
            <option value="">Examination sessions only</option>
            {timetables.data?.rows.map((t) => (
              <option value={t.id} key={t.id}>
                {labelOrId(t.class_name, t.class_id)} · {t.status} · {t.effective_from} –{" "}
                {t.effective_to || "open-ended"}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-slate-600">
          All accessible exams appear on their local start date. Lessons repeat within the selected timetable
          dates. Holidays and cancellations are not included.
        </p>
        <Feedback query={sessions} name="sessions" />
        <Feedback query={timetables} name="timetables" />
        {id && <Feedback query={detail} name="weekly lessons" />}
        {labels.labelsIncomplete && <p role="alert">Some class or examination names are unavailable.</p>}
      </section>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)]">
        <section className="schedule-panel self-start">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-lg" aria-live="polite">
              {date(1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </h2>
            <div className="flex items-center gap-1">
              <button
                className="btn-secondary"
                disabled={year === 1000 && month === 1}
                aria-label="Previous month"
                onClick={() => shift(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button className="btn-secondary" onClick={() => select(today)}>
                Today
              </button>
              <button
                className="btn-secondary"
                disabled={year === 9999 && month === 12}
                aria-label="Next month"
                onClick={() => shift(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="calendar-days">
            {WEEKDAY_LABELS.map((d) => (
              <span key={d}>{d.slice(0, 3)}</span>
            ))}
            {days.map(({ key, exams, lessons }, i) => (
              <button
                key={key}
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                onClick={() => select(key)}
                aria-pressed={key === day}
                aria-current={key === today ? "date" : undefined}
                aria-label={key + ", " + exams.length + " exams, " + lessons.length + " lessons"}
              >
                {i + 1}
                <span>
                  {exams.length > 0 && <b className="bg-amber-200 text-amber-950">{exams.length}</b>}
                  {lessons.length > 0 && <b className="bg-teal-100 text-teal-950">{lessons.length}</b>}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs">
            <span className="rounded bg-amber-200 p-1">Exams</span>
            <span className="rounded bg-teal-100 p-1">Lessons</span>
          </div>
        </section>
        <section className="schedule-panel space-y-3">
          <label className="block text-sm">
            Go to date
            <input
              className="input-field mt-1"
              type="date"
              min="1000-01-01"
              max="9999-12-31"
              value={day}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) select(e.target.value);
              }}
            />
          </label>
          <h2 className="font-bold">
            {selected.d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          {sessions.isSuccess && !selected.exams.length && <p>No exam starts shown.</p>}
          {selected.exams.map((s) => (
            <button
              key={s.id}
              onClick={() => onSession(s.id)}
              className="block w-full text-left rounded-xl bg-amber-50 p-3 text-sm hover:ring-2"
            >
              <strong>
                {labels.examinationLabel(s.examination_id)} · {labels.classLabel(s.class_id)}
              </strong>
              <span className="block">
                {formatSessionTimestamp(s.starts_at)} – {formatSessionTimestamp(s.ends_at)}
              </span>
              <span className="block">{s.location}</span>
              <StatusBadge status={s.status} /> View session
            </button>
          ))}
          {timetable && (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                <strong>{timetable.class_name}</strong>
                <StatusBadge status={timetable.status} />
              </div>
              {!selected.active ? (
                <p>Outside the timetable dates.</p>
              ) : (
                !selected.lessons.length && <p>No weekly lessons on this day.</p>
              )}
              {selected.lessons.map((e) => (
                <article key={e.id} className="bg-teal-50 rounded-xl p-3 text-sm">
                  <strong>
                    {formatTimeRange(e.start_time, e.end_time)} · {e.subject_name}
                  </strong>
                  <p>
                    {e.teacher_name} {e.venue}
                  </p>
                </article>
              ))}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
