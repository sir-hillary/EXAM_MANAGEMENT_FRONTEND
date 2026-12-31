import Dialog from "../../../components/ui/Dialog";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { academicApi } from "../../../api/academic.api";
import { teachingApi } from "../../../api/teaching.api";
import { allPages } from "../../../api/examinationTemplates.api";

export function Notice({ query }) {
  if (query.isError)
    return (
      <p role="alert">
        {query.error.message}{" "}
        <button type="button" className="btn-secondary" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    );
  if (query.isLoading) return <p role="status">Loading…</p>;
  return null;
}

function useDirectory(scope) {
  return useQuery({
    queryKey: [...scope, "examiner-directory"],
    queryFn: async () => {
      const [classes, teachers] = await Promise.all([
        allPages(academicApi.classes),
        allPages(teachingApi.teachers),
      ]);
      return { classes, teachers };
    },
    retry: false,
    gcTime: 0,
  });
}

export function Nominations({ scope, rows, remove, components }) {
  const directory = useDirectory(scope);
  return (
    <div className="space-y-2 text-sm">
      <Notice query={directory} />
      {rows.map((e, i) => {
        const person = directory.data?.teachers.find((t) => t.id === e.teacher_id);
        const room = directory.data?.classes.find((c) => c.id === e.class_id);
        return (
          <div
            key={e.assignment_id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 wrap-anywhere"
          >
            <div>
              <strong>{person ? person.first_name + " " + person.last_name : e.teacher_id}</strong>
              <p>
                {room ? room.academic_year_code + " · " + room.name : e.class_id} ·{" "}
                {components.find((c) => c.subject_id === e.subject_id)?.subject_name ||
                  e.exam_subject_code ||
                  "Removed component"}
              </p>
              <p>
                {e.starts_on} – {e.ends_on}
              </p>
            </div>
            {remove && (
              <button type="button" className="btn-secondary" onClick={() => remove(i)}>
                Remove examiner
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Picker({ scope, subject, grades, add, close }) {
  const directory = useDirectory(scope);
  const [room, setRoom] = useState("");
  const [offering, select] = useState("");
  const [start, from] = useState("");
  const [end, until] = useState("");
  const [assignment, choose] = useState("");
  const classes =
    directory.data?.classes.filter((c) => c.is_active && grades.some((g) => g.id === c.grade_level_id)) || [];
  const selected = classes.find((c) => c.id === room);
  const year = useQuery({
    queryKey: [...scope, "year", selected?.academic_year_id],
    queryFn: () => academicApi.year(selected.academic_year_id).then((r) => r.data),
    enabled: !!selected,
  });
  const offerings = useQuery({
    queryKey: [...scope, "offerings", room],
    queryFn: () => allPages(teachingApi.offerings, { class_id: room, is_active: true }),
    enabled: !!selected,
  });
  const available =
    offerings.data?.filter(
      (o) =>
        o.is_active && o.subject_is_active && subject.components.some((c) => c.subject_id === o.subject_id),
    ) || [];
  const complete = subject.components.every((c) => available.some((o) => o.subject_id === c.subject_id));
  const current = available.find((o) => o.id === offering);
  const assignments = useQuery({
    queryKey: [...scope, "assignments", offering],
    queryFn: () => allPages((p) => teachingApi.offeringAssignments(offering, p)),
    enabled: complete && !!current,
  });
  const dates =
    year.data && start && end && start <= end && year.data.starts_on <= start && end <= year.data.ends_on;
  const eligible =
    dates && complete && current
      ? assignments.data?.filter(
          (a) =>
            a.class_id === room &&
            a.subject_id === current.subject_id &&
            a.starts_on <= start &&
            (!a.ends_on || a.ends_on >= end) &&
            directory.data.teachers.some((t) => t.id === a.teacher_id && t.is_active),
        ) || []
      : [];
  const choice = eligible.find((a) => a.id === assignment);
  const duplicate = subject.examiners.some(
    (e) => e.class_id === room && (subject.mode === "SHARED_PAPER" || e.subject_id === current?.subject_id),
  );
  return (
    <div className="space-y-3 rounded-xl border border-teal-200 p-3">
      <p className="text-sm">
        Choose one teaching assignment covering the full examination window. A nomination does not grant mark
        entry.
      </p>
      {[directory, year, offerings, assignments].map((q, i) => (
        <Notice key={i} query={q} />
      ))}
      <label>
        Class and year
        <select
          className="input-field"
          value={room}
          onChange={(e) => {
            setRoom(e.target.value);
            select("");
            choose("");
            from("");
            until("");
          }}
        >
          <option value="">Choose class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.academic_year_code} · {c.name}
            </option>
          ))}
        </select>
      </label>
      {selected && offerings.isSuccess && !complete && (
        <p role="alert">This class needs active offerings for every component.</p>
      )}
      {selected && complete && (
        <>
          <label>
            Teaching assignment subject
            <select
              className="input-field"
              value={offering}
              onChange={(e) => {
                select(e.target.value);
                choose("");
              }}
            >
              <option value="">Choose subject</option>
              {available.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.subject_name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              Exam start
              <input
                type="date"
                className="input-field"
                min={year.data?.starts_on}
                max={year.data?.ends_on}
                value={start}
                onChange={(e) => {
                  from(e.target.value);
                  choose("");
                }}
              />
            </label>
            <label>
              Exam end
              <input
                type="date"
                className="input-field"
                min={start || year.data?.starts_on}
                max={year.data?.ends_on}
                value={end}
                onChange={(e) => {
                  until(e.target.value);
                  choose("");
                }}
              />
            </label>
          </div>
          {start && end && year.isSuccess && !dates && (
            <p role="alert">Use ordered dates within the selected academic year.</p>
          )}
          {dates && current && assignments.isSuccess && (
            <label>
              Eligible examiner
              <select className="input-field" value={assignment} onChange={(e) => choose(e.target.value)}>
                <option value="">
                  {eligible.length ? "Choose teacher" : "No teacher covers these dates"}
                </option>
                {eligible.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.teacher_name} · {a.employee_number}
                  </option>
                ))}
              </select>
            </label>
          )}
          {duplicate && <p role="alert">Remove the existing nomination before replacing it.</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" type="button" onClick={close}>
          Cancel nomination
        </button>
        <button
          className="btn-primary"
          type="button"
          disabled={!choice || duplicate}
          onClick={() =>
            add({
              assignment_id: choice.id,
              teacher_id: choice.teacher_id,
              subject_id: choice.subject_id,
              class_id: room,
              starts_on: start,
              ends_on: end,
            })
          }
        >
          Nominate teacher
        </button>
      </div>
    </div>
  );
}

export default function TemplateExaminers({ scope, subject, grades, set }) {
  const [open, toggle] = useState(false);
  const change = (examiners) => set({ ...subject, examiners });
  return (
    <div className="space-y-2">
      {!!subject.examiners.length && (
        <Nominations
          components={subject.components}
          rows={subject.examiners}
          scope={scope}
          remove={(i) => change(subject.examiners.filter((_, j) => i !== j))}
        />
      )}
      {open ? (
        <Dialog title="Nominate an examiner" onClose={() => toggle(false)}>
          <Picker
            scope={scope}
            subject={subject}
            grades={grades}
            close={() => toggle(false)}
            add={(e) => {
              change([...subject.examiners, e]);
              toggle(false);
            }}
          />
        </Dialog>
      ) : (
        <button
          type="button"
          className="btn-secondary"
          disabled={!subject.components.length}
          onClick={() => toggle(true)}
        >
          Add examiner
        </button>
      )}
    </div>
  );
}
