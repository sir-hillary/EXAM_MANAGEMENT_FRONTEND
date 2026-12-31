import DayFocus from "./DayFocus";
import { useEffect, useRef, useState } from "react";
import WeeklyCoverage from "./WeeklyCoverage.jsx";
import { Maximize2, Minimize2 } from "lucide-react";
import Dialog from "../../components/ui/Dialog.jsx";
import ConfirmDialog from "../../components/ui/ConfirmDialog.jsx";
import { useTimetablePalette, usePreviewTimetableEntries, useBatchTimetableEntries } from "../../hooks/useTimetableBuilder.js";
import { formatTimeRange, formatWeekday } from "./schedulingUtils.js";
import { TeacherPalette } from "./TeacherPalette.jsx";
import { pairKey, subjectColor } from "./timetablePalette.js";
import { applyStroke, indexEntries, operationsFor, periodTimes, slotKey } from "./timetableDraft.js";

const slotLabel = slot => `${formatWeekday(slot.day_of_week)} period ${slot.period}`;

function EditorGrid({ fullscreen, draft, changed, flagged, times, setTimes, rows, weekends, source, setSource, mode, edit }) {
  const drag = useRef(null);
  const [range, setRange] = useState(null);
  const [dayFilter, setDayFilter] = useState(0);
  const allDays = Array.from({ length: weekends ? 7 : 5 }, (_, i) => i + 1);
  const day = allDays.includes(dayFilter) ? dayFilter : 0;
  const days = day ? [day] : allDays;

  function click(slot) {
    if (mode === "move" && !source && draft.has(slotKey(slot))) return setSource(slot);
    edit(source ?? slot, slot);
  }

  return (
    <>
    <DayFocus days={allDays} day={day} onChange={setDayFilter} entries={[...draft.values()]} />
    <div className={`overflow-auto rounded-xl border border-slate-200 ${fullscreen ? "max-h-[70dvh]" : "max-h-[48vh]"}`}>
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs" style={{ minWidth: 120 + days.length * 132 }}>
        <caption className="sr-only">Editable weekly timetable</caption>
        <thead className="sticky top-0 z-10 bg-slate-100">
          <tr><th scope="col" className="sticky left-0 w-28 bg-slate-100 p-2">Period</th>
            {days.map(day => <th scope="col" key={day} className="p-2">{formatWeekday(day)}</th>)}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => i + 1).map(period => (
            <tr key={period}>
              <th scope="row" className="sticky left-0 border-t border-slate-200 bg-slate-50 p-1.5">
                Period {period}
                {["start_time", "end_time"].map(field => (
                  <input key={field} type="time" aria-label={`Period ${period} ${field.replace("_", " ")}`}
                    className="mt-1 block w-full rounded border border-slate-200 bg-white p-1 font-normal"
                    value={times[period]?.[field]?.slice(0, 5) ?? ""}
                    onChange={event => setTimes({ ...times, [period]: { ...times[period], [field]: event.target.value } })} />
                ))}
              </th>
              {days.map(day_of_week => {
                const slot = { day_of_week, period };
                const key = slotKey(slot);
                const entry = draft.get(key);
                const error = flagged.has(key);
                const focused = (source && slotKey(source) === key) || (range &&
                  day_of_week >= range.left && day_of_week <= range.right &&
                  period >= range.top && period <= range.bottom);
                return (
                  <td key={day_of_week} className="border-t border-l border-slate-100 p-1">
                    <button type="button" aria-label={`${slotLabel(slot)}, ${entry ? entry.subject_name + " with " + entry.teacher_name : "empty"}${error ? ", conflict" : ""}`}
                      className={`min-h-24 w-full rounded-md border-l-4 p-2 text-left wrap-anywhere hover:ring-2 hover:ring-blue-400
                        ${entry ? subjectColor(entry) : "border-transparent bg-slate-50"}
                        ${error ? "ring-2 ring-red-600" : focused ? "ring-2 ring-blue-700" : changed.has(key) ? "ring-1 ring-blue-500" : ""}`}
                      draggable={mode !== "move" || Boolean(entry)}
                      onDragStart={event => {
                        drag.current = slot;
                        event.dataTransfer.setData("text/plain", key);
                        event.dataTransfer.effectAllowed = mode === "move" ? "move" : "copy";
                      }}
                      onDragOver={event => {
                        if (!drag.current) return;
                        event.preventDefault();
                        const anchor = mode === "move" ? slot : drag.current;
                        setRange({
                          left: Math.min(anchor.day_of_week, day_of_week), right: Math.max(anchor.day_of_week, day_of_week),
                          top: Math.min(anchor.period, period), bottom: Math.max(anchor.period, period),
                        });
                      }}
                      onDragEnd={() => { drag.current = null; setRange(null); }}
                      onDrop={event => {
                        event.preventDefault();
                        if (drag.current) edit(drag.current, slot);
                        drag.current = null;
                        setRange(null);
                      }}
                      onClick={() => click(slot)}>
                      {entry ? <>
                        <strong className="block">{entry.subject_name}</strong>
                        <span className="block">{entry.teacher_name}</span>
                        <span className="block">{formatTimeRange(entry.start_time, entry.end_time)}</span>
                        {entry.venue}
                      </> : <span className="block text-center text-slate-500">{changed.has(key) ? "Removed" : "—"}</span>}
                      {entry && changed.has(key) && <span className="block font-semibold text-blue-800">Edited</span>}
                      {error && <strong className="block text-red-800">Conflict</strong>}
                    </button>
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

export default function TimetableBuilder({ initial, current, onClose }) {
  const [fullscreen, setFullscreen] = useState(false);
  const entries = initial.entries ?? [];
  const [original] = useState(() => indexEntries(entries));
  const [history, setHistory] = useState([original]);
  const [redo, setRedo] = useState([]);
  const draft = history.at(-1);
  const [times, setTimes] = useState(() => periodTimes(entries));
  const [rows, setRows] = useState(Math.max(1, ...entries.map(entry => entry.period)));
  const [weekends, setWeekends] = useState(entries.some(entry => entry.day_of_week > 5));
  const [venue, setVenue] = useState("");
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState("paint");
  const [source, setSource] = useState(null);
  const [error, setError] = useState("");
  const [discard, setDiscard] = useState(false);
  const [expired, setExpired] = useState(false);
  const palette = useTimetablePalette(initial.id);
  const preview = usePreviewTimetableEntries(initial.id);
  const save = useBatchTimetableEntries(initial.id);
  const pending = preview.isPending || save.isPending;
  const stale = (preview.data && preview.data.data.revision !== initial.revision) || expired || current?.revision !== initial.revision || current?.status !== initial.status ||
    (palette.data && palette.data.revision !== initial.revision);
  const offerings = palette.isSuccess && !stale ? palette.data.offerings : [];
  const brushes = offerings.flatMap(offering => offering.teachers.map(teacher => ({
    class_subject_allocation_id: offering.class_subject_allocation_id, subject_name: offering.subject_name,
    subject_code: offering.subject_code, subject_id: offering.subject_id,
    teacher_id: teacher.teacher_id, teacher_name: teacher.teacher_name,
  })));
  const brush = brushes.find(item => pairKey(item) === selected);
  const operations = operationsFor(original, draft);
  const dirty = operations.length > 0;
  const changed = new Set(operations.map(slotKey));
  const result = preview.data?.data;
  const failure = save.error ?? preview.error;
  const conflicts = failure?.details?.conflicts ?? result?.conflicts ?? [];
  const flagged = new Set(conflicts.flatMap(item => item.slots ?? []).map(slotKey));

  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function resetFeedback() {
    setSource(null);
    setError("");
    preview.reset();
    save.reset();
  }

  function edit(from, to) {
    if (pending || stale) return;
    setSource(null);
    try {
      const next = applyStroke(draft, from, to, { mode, brush, times, venue });
      if (!operationsFor(draft, next).length) { setError(""); return; }
      if (operationsFor(original, next).length > 100) throw new Error("Save up to 100 changed slots at a time.");
      resetFeedback();
      setRedo([]);
      setHistory([...history.slice(-99), next]);
    } catch (reason) {
      preview.reset();
      setError(reason.message);
    }
  }

  function submit(saving) {
    if (pending || stale || !dirty || (saving && !result?.valid)) return;
    setError("");
    setSource(null);
    save.reset();
    const mutation = saving ? save : preview;
    mutation.mutate({ expected_revision: initial.revision, operations }, {
      onSuccess: saving ? onClose : undefined,
      onError: reason => {
        if (["TIMETABLE_REVISION_CONFLICT", "INVALID_TIMETABLE_STATE", "STALE_TIMETABLE_SLOT"].includes(reason.details?.code)) {
          setExpired(true);
        }
      },
    });
  }

  function close() {
    if (pending || discard) return;
    if (dirty) setDiscard(true);
    else onClose();
  }

  return (
    <Dialog title={`Build timetable · ${initial.class_name}`} width="xl" onClose={close}
      fullscreen={fullscreen}
      headerAction={
        <button type="button" className="btn-secondary inline-flex items-center gap-2"
          onClick={() => setFullscreen(value => !value)}>
          {fullscreen ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
          {fullscreen ? "Exit fullscreen" : "Fullscreen"}
        </button>
      }>
      {stale && <p role="alert" className="rounded bg-amber-50 p-3 text-sm">The timetable has changed. Your edits are still shown. Close and reopen the builder to load the latest version.</p>}
      <fieldset disabled={pending || Boolean(stale)} className="builder-tools min-w-0 space-y-3">
        {palette.isLoading ? <p role="status">Loading teacher palette…</p> : palette.isError ?
          <p role="alert">Unable to load the teacher palette. <button type="button" className="underline" onClick={() => palette.refetch()}>Retry</button></p> :
          !stale && <TeacherPalette painting offerings={offerings} selected={brush && selected} onSelect={key => {
            setMode("paint"); setSource(null); setSelected(key);
          }} />}
        <div className="brush-bar flex flex-wrap items-center gap-2">
          {["paint", "move", "erase"].map(tool => (
            <button key={tool} type="button" aria-pressed={mode === tool}
              className={mode === tool ? "btn-primary" : "btn-secondary"}
              onClick={() => { setMode(tool); setSource(null); setError(""); }}>
              {{ paint: "Paint", move: "Move / swap", erase: "Erase" }[tool]}
            </button>
          ))}
          <button type="button" className="btn-secondary" disabled={history.length < 2}
            onClick={() => { resetFeedback(); setRedo([...redo, draft]); setHistory(history.slice(0, -1)); }}>Undo</button>
          <button type="button" className="btn-secondary" disabled={!redo.length}
            onClick={() => { resetFeedback(); setHistory([...history, redo.at(-1)]); setRedo(redo.slice(0, -1)); }}>Redo</button>
          <input aria-label="Brush venue" placeholder="Venue (optional)" maxLength={200} value={venue}
            onChange={event => setVenue(event.target.value)} className="min-w-0 rounded-md border border-slate-300 p-2 text-sm" />
        </div>
        <p className="text-xs text-slate-600">
          {mode === "move" ? source ? `Moving ${slotLabel(source)}. Select a destination or the same slot to cancel.`
            : "Drag a lesson or select two slots. Occupied destinations swap lessons. Times stay with the slots."
            : mode === "erase" ? "Click a slot or drag across a rectangle to remove lessons from the draft."
            : brush ? `Painting ${brush.subject_name} with ${brush.teacher_name}. Drag to fill a rectangle, including occupied slots.` : "Choose a brush to paint lessons."}
          {" "}Period times apply to empty slots. Painting over a lesson keeps its time and notes.
        </p>
        <EditorGrid {...{ fullscreen, draft, changed, flagged, times, setTimes, rows, weekends, source, setSource, mode, edit }} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" disabled={rows >= 100} onClick={() => setRows(rows + 1)}>Add period</button>
          {!weekends && <button type="button" className="btn-secondary" onClick={() => setWeekends(true)}>Show weekend</button>}
        </div>
      </fieldset>
      {(error || failure) && <p role="alert" className="text-sm text-red-800">{error || failure.message}</p>}
      {conflicts.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-900">
          {conflicts.map((item, index) => <li key={index}><strong>{item.slots?.map(slotLabel).join(", ")}</strong> {item.message}</li>)}
        </ul>
      )}
      {!stale && !failure && result?.coverage?.subjects && (
        <WeeklyCoverage coverage={result.coverage} proposed />
      )}
      {result?.valid && !failure && !stale && <p role="status" className="text-sm text-teal-800">No conflicts found. Saving checks availability again.</p>}
      <div className="builder-save sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white py-3">
        <span className="mr-auto text-sm" role="status">{operations.length} of 100 slots changed</span>
        <button type="button" className="btn-secondary" disabled={pending} onClick={close}>Close builder</button>
        <button type="button" className="btn-secondary" disabled={pending || !dirty || stale} onClick={() => submit(false)}>
          {preview.isPending ? "Checking…" : "Preview changes"}
        </button>
        <button type="button" className="btn-primary" disabled={pending || !dirty || stale || !result?.valid || Boolean(failure)}
          onClick={() => submit(true)}>{save.isPending ? "Saving…" : "Save batch"}</button>
      </div>
      <ConfirmDialog isOpen={discard} title="Discard unsaved lessons?" message="Your builder changes will be lost."
        confirmLabel="Discard changes" onClose={() => setDiscard(false)} onConfirm={onClose} />
    </Dialog>
  );
}
