import { useState } from "react";
import { Check } from "lucide-react";
import { pairKey, subjectColor } from "./timetablePalette.js";

export function TeacherPalette({ offerings, selected, onSelect, matches, painting = false }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = offerings.flatMap(item => {
    if (!query || [item.subject_code, item.subject_name].join(" ").toLowerCase().includes(query)) return [item];
    const teachers = item.teachers.filter(t => t.teacher_name.toLowerCase().includes(query));
    return teachers.length ? [{ ...item, teachers }] : [];
  });
  return (
    <section aria-label="Eligible teacher palette" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">Teacher palette</h4>
        {selected && <button type="button" className="text-xs font-semibold text-blue-800 underline"
          onClick={() => onSelect(null)}>{painting ? "Clear brush" : "Clear highlight"}</button>}
      </div>
      {offerings.length === 0 ? <p className="text-sm text-slate-500">No active subject offerings.</p> : (
        <>
          <p className="text-xs text-slate-600" role="status">
            {painting ? "Choose a subject and teacher, then click or drag across lesson slots." : selected ? `${matches} matching ${matches === 1 ? "lesson" : "lessons"} this week`
              : "Select a teacher to highlight their lessons for that subject. Assignments cover the full timetable date range."}
          </p>
          <input aria-label="Search palette" className="input-field" type="search"
            placeholder="Search by subject, code or teacher" value={search} onChange={e => setSearch(e.target.value)} />
          {!visible.length && <p>No matching subjects or teachers.</p>}
          <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {visible.map(offering => (
              <div key={offering.class_subject_allocation_id}
                className={`rounded-lg border-l-4 p-2.5 wrap-anywhere ${subjectColor(offering)}`}>
                <div className="mb-1.5 text-sm font-semibold text-slate-900">
                  {offering.subject_name} <span className="text-xs font-normal text-slate-600">{offering.subject_code}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {offering.teachers.length === 0 && <span className="text-xs text-slate-600">No eligible teacher</span>}
                  {offering.teachers.map(teacher => {
                    const key = pairKey(offering, teacher);
                    const active = selected === key;
                    return (
                      <button key={teacher.teacher_id} type="button" aria-pressed={active}
                        aria-label={`${painting ? "Paint" : "Highlight"} ${offering.subject_name} with ${teacher.teacher_name}`}
                        onClick={() => onSelect(active ? null : key)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-left text-xs text-slate-800 hover:border-slate-500 aria-pressed:bg-slate-900 aria-pressed:text-white">
                        {active && <Check size={14} aria-hidden="true" />}{teacher.teacher_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
