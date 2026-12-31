import { useState } from "react";
import Dialog from "../../components/ui/Dialog.jsx";
import { useRemoveTimetableRequirement, useSaveTimetableRequirement } from "../../hooks/useTimetableBuilder.js";

function RequirementDialog({ subject, revision, id, removing, onClose }) {
  const save = useSaveTimetableRequirement(id);
  const remove = useRemoveTimetableRequirement(id);
  const mutation = removing ? remove : save;
  const [minimum, setMinimum] = useState(String(subject.minimum_lessons ?? ""));
  const valid = /^\d+$/.test(minimum) && Number(minimum) <= 700;
  const stale = ["TIMETABLE_REVISION_CONFLICT", "INVALID_TIMETABLE_STATE"].includes(mutation.error?.details?.code);
  function submit(event) {
    event.preventDefault();
    if (stale || mutation.isPending || (!removing && !valid)) return;
    const input = { allocationId: subject.class_subject_allocation_id, expected_revision: revision };
    if (!removing) input.minimum_lessons = Number(minimum);
    mutation.mutate(input, { onSuccess: onClose });
  }

  return (
    <Dialog title={`${removing ? "Remove" : "Set"} minimum · ${subject.subject_name}`}
      width="md" onClose={onClose} busy={mutation.isPending}>
      <form className="space-y-4 text-sm" onSubmit={submit}>
        {removing ? (
          <p>Remove the weekly minimum of {subject.minimum_lessons}? All scheduled lessons will stay in place.</p>
        ) : (
          <label className="block font-medium">Minimum lessons per week
            <input autoComplete="off" type="text" inputMode="numeric" className="input-field mt-1"
              value={minimum} onChange={event => setMinimum(event.target.value)} disabled={mutation.isPending}
              aria-describedby="minimum-help" aria-invalid={!valid && minimum !== ""} />
          </label>
        )}
        {!removing && <p id="minimum-help" className="text-slate-600">Enter a whole number from 0 to 700. Zero keeps the minimum configured.</p>}
        {mutation.error && <p role="alert" className="text-red-800">{stale
          ? "The timetable changed. Close this form and review the latest coverage." : mutation.error.message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={mutation.isPending}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={stale || mutation.isPending || (!removing && !valid)}>
            {mutation.isPending ? "Saving…" : removing ? "Remove minimum" : "Save minimum"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function WeeklyCoverage({ coverage, editable = false, proposed = false }) {
  const [edit, setEdit] = useState(null);
  const { configured_subjects: configured, unsatisfied_subjects: short, subjects } = coverage;
  const title = proposed ? "Proposed weekly coverage" : "Weekly coverage";
  return (
    <section aria-label={title} className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${short ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-700"}`}>
          {configured ? `${configured - short} of ${configured} minimums met` : "No minimums configured"}
        </span>
      </div>
      {!coverage.requirements_satisfied && (
        <p className="text-amber-900">You can save lessons, but publication requires all weekly minimums to be met.</p>
      )}
      {subjects.length === 0 ? <p>No applicable subjects.</p> : (
        <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
          <table className="coverage-table w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
              <tr>{["Subject", "Lessons", "Minimum", "Remaining", "Status", ...(editable ? ["Actions"] : [])]
                .map(label => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {subjects.map(row => {
                const set = row.minimum_lessons !== null;
                return (
                  <tr key={row.class_subject_allocation_id} className="border-t border-slate-100">
                    <th scope="row" className="p-2 font-medium">{row.subject_name}
                      <span className="block text-xs text-slate-500">{row.subject_code}{!row.is_active && " · Inactive"}</span>
                      {row.minimum_lessons > 0 && <progress className="block mt-1 h-2 w-24 accent-teal-600"
                        aria-label={row.subject_name + " weekly minimum"} max={row.minimum_lessons} value={row.actual_lessons} />}
                    </th>
                    <td data-label="Lessons" className="p-2">{row.actual_lessons}</td>
                    <td data-label="Minimum" className="p-2">{row.minimum_lessons ?? "—"}</td>
                    <td data-label="Remaining" className="p-2">{row.remaining_lessons ?? "—"}</td>
                    <td data-label="Status" className="p-2">{!set ? "Unconfigured" : row.satisfied
                      ? <span className="text-teal-800">Met</span> : <strong className="text-amber-800">Shortfall</strong>}</td>
                    {editable && <td data-label="Actions" className="p-2">
                      <div className="flex gap-3">
                        {(row.is_active || set) && <button type="button" className="font-medium text-blue-800 underline"
                          aria-label={`${set ? "Edit" : "Set"} minimum for ${row.subject_name}`}
                          onClick={() => setEdit({ subject: row, revision: coverage.revision })}>{set ? "Edit" : "Set"}</button>}
                        {set && <button type="button" className="text-red-700 underline" aria-label={`Remove minimum for ${row.subject_name}`}
                          onClick={() => setEdit({ subject: row, revision: coverage.revision, removing: true })}>Remove</button>}
                      </div>
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editable && edit && <RequirementDialog {...edit} id={coverage.timetable_id} onClose={() => setEdit(null)} />}
    </section>
  );
}
