import DayFocus from "./DayFocus";
import { useState } from "react";
import { CalendarDays, Check, List, MapPin, Pencil, Trash2 } from "lucide-react";
import { useTimetablePalette } from "../../hooks/useTimetableBuilder.js";
import { formatTimeRange, formatWeekday, labelOrId } from "./schedulingUtils.js";

import { TeacherPalette } from "./TeacherPalette.jsx";
import { pairKey, subjectColor } from "./timetablePalette.js";

function WeekGrid({ entries, selected, editable, onEdit, onRemove, emptyState }) {
  const slots = new Map(entries.map(entry => [`${entry.day_of_week}:${entry.period}`, entry]));
  const [dayFilter, setDayFilter] = useState(0);
  const allDays = [1, 2, 3, 4, 5, 6, 7].filter(day => day <= 5 || entries.some(entry => entry.day_of_week === day));
  const day = allDays.includes(dayFilter) ? dayFilter : 0;
  const days = day ? [day] : allDays;
  const periods = Array.from({ length: Math.max(0, ...entries.map(entry => entry.period)) }, (_, i) => i + 1);
  return (
    <>
    <DayFocus days={allDays} day={day} onChange={setDayFilter} entries={entries} />
    <div role="region" aria-label="Weekly lessons" tabIndex={0}
      className="max-h-[52vh] overflow-auto rounded-xl border border-slate-200">
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs"
        style={{ minWidth: 64 + days.length * 142 }}>
        <caption className="sr-only">Weekly timetable by day and period</caption>
        <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
          <tr>
            <th scope="col" className="sticky left-0 w-16 bg-slate-100 p-2">Period</th>
            {days.map(day => <th key={day} scope="col" className="p-3">{formatWeekday(day)}</th>)}
          </tr>
        </thead>
        <tbody>
          {!entries.length && <tr><td colSpan={days.length + 1}>{emptyState}</td></tr>}
          {periods.map(period => (
            <tr key={period}>
              <th scope="row" className="sticky left-0 border-t border-slate-200 bg-slate-50 text-center text-sm text-slate-600">{period}</th>
              {days.map(day => {
                const entry = slots.get(`${day}:${period}`);
                const match = entry && selected === pairKey(entry);
                const slot = `${formatWeekday(day)} period ${period} entry`;
                return (
                  <td key={day} className="border-t border-l border-slate-100 p-1 align-top">
                    {entry ? (
                      <div className={`space-y-1 rounded-md border-l-4 p-2 wrap-anywhere text-slate-700 ${subjectColor(entry)} ${match ? "ring-2 ring-slate-800" : ""}`}>
                        {match && <span className="flex items-center gap-1 font-semibold"><Check size={13} aria-hidden="true" />Match</span>}
                        <div className="font-semibold text-slate-950">{labelOrId(entry.subject_name, entry.subject_id)}</div>
                        <div className="tabular-nums">{formatTimeRange(entry.start_time, entry.end_time)}</div>
                        <div>{labelOrId(entry.teacher_name, entry.teacher_id)}</div>
                        {entry.venue && <div className="flex items-center gap-1"><MapPin size={12} className="shrink-0" aria-hidden="true" />{entry.venue}</div>}
                        {editable && (
                          <div className="flex justify-end gap-1">
                            <button type="button" aria-label={`Edit ${slot}`} title="Edit entry" className="rounded p-2 hover:bg-white" onClick={() => onEdit(entry)}><Pencil size={15} /></button>
                            <button type="button" aria-label={`Remove ${slot}`} title="Remove entry" className="rounded p-2 text-red-700 hover:bg-white" onClick={() => onRemove(entry)}><Trash2 size={15} /></button>
                          </div>
                        )}
                      </div>
                    ) : <div className="py-3 text-center text-slate-400"><span aria-hidden="true">—</span><span className="sr-only">Free</span></div>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

export default function TimetableWeek({ timetable, entries, editable, onEdit, onRemove, onRefresh, children }) {
  const [list, setList] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const palette = useTimetablePalette(timetable.id, editable && !list);
  const mismatch = palette.data && palette.data.revision !== timetable.revision;
  const offerings = palette.data?.offerings ?? [];
  const selected = editable && palette.isSuccess && !mismatch && offerings.some(offering =>
    offering.teachers.some(teacher => pairKey(offering, teacher) === highlight))
    ? highlight : null;
  return (
    <section aria-label="Weekly schedule" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">Weekly schedule <span className="text-sm font-normal text-slate-500">· {entries.length} {entries.length === 1 ? "lesson" : "lessons"}</span></h3>
        <div role="group" aria-label="Schedule view" className="flex rounded-lg bg-slate-100 p-1">
          <button type="button" aria-pressed={!list} onClick={() => setList(false)} className="flex items-center gap-1 rounded-md px-3 py-1.5 text-sm aria-pressed:bg-white aria-pressed:shadow-sm"><CalendarDays size={15} /> Week</button>
          <button type="button" aria-pressed={list} onClick={() => setList(true)} className="flex items-center gap-1 rounded-md px-3 py-1.5 text-sm aria-pressed:bg-white aria-pressed:shadow-sm"><List size={15} /> List</button>
        </div>
      </div>
      {!list && editable && (
        palette.isLoading ? <p role="status">Loading teacher palette…</p> :
        palette.isError || mismatch ? (
          <p role="alert" className="text-sm text-amber-900">
            {mismatch ? "The timetable and teacher palette have different revisions." : "Unable to load the teacher palette."}{" "}
            <button type="button" className="font-semibold underline" onClick={() => {
              if (mismatch) onRefresh();
              palette.refetch();
            }}>Retry</button>
          </p>
        ) : <TeacherPalette offerings={offerings} selected={selected} onSelect={setHighlight}
          matches={entries.filter(entry => pairKey(entry) === selected).length} />
      )}
      {list ? children : (
        <WeekGrid emptyState={children} entries={entries} selected={selected} editable={editable} onEdit={onEdit} onRemove={onRemove} />
      )}
    </section>
  );
}
