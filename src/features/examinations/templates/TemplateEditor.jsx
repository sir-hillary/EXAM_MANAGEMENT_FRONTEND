import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { allPages, templatesApi } from "../../../api/examinationTemplates.api";
import { teachingApi } from "../../../api/teaching.api";
import Dialog from "../../../components/ui/Dialog";
import { blankSubject, draftError, draftOf, modes, toPayload, weightTotal } from "./templateRules";
import TemplateExaminers, { Notice } from "./TemplateExaminers";

const codeProps = {
  required: true,
  maxLength: 50,
  pattern: "[A-Za-z0-9][A-Za-z0-9_\\-]{0,49}",
  title: "Start with a letter or digit. Use letters, digits, hyphens and underscores.",
};
const numeric = {
  type: "number",
  inputMode: "decimal",
  step: "0.01",
  min: "0.01",
  max: "99999999.99",
  required: true,
  className: "input-field",
};

function Maximum({ item, set, grades }) {
  const overrides = item.grade_overrides || [];
  const change = (grade_overrides) => set({ ...item, grade_overrides });
  return (
    <div className="min-w-0 space-y-2">
      <label>
        Maximum marks
        <input
          {...numeric}
          value={item.maximum_marks ?? ""}
          onChange={(e) => set({ ...item, maximum_marks: e.target.value })}
        />
      </label>
      {overrides.map((o, i) => (
        <div key={o.grade_level_id} className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            {grades.find((g) => g.id === o.grade_level_id)?.name || "Inactive grade"} maximum
            <input
              {...numeric}
              value={o.maximum_marks}
              onChange={(e) =>
                change(overrides.map((r, j) => (i === j ? { ...o, maximum_marks: e.target.value } : r)))
              }
            />
          </label>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => change(overrides.filter((_, j) => i !== j))}
          >
            Remove override
          </button>
        </div>
      ))}
      {grades.length > 0 && overrides.length < 30 && (
        <label>
          Grade override (optional)
          <select
            className="input-field"
            value=""
            onChange={(e) => {
              if (e.target.value)
                change([...overrides, { grade_level_id: e.target.value, maximum_marks: "" }]);
            }}
          >
            <option value="">Use a different maximum</option>
            {grades
              .filter((g) => !overrides.some((o) => o.grade_level_id === g.id))
              .map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </div>
  );
}

function SubjectEditor({ subject: s, set, subjects, grades, scope, used }) {
  const shared = s.mode === "SHARED_PAPER";
  const weighted = s.mode === "WEIGHTED";
  function add(id) {
    const row = subjects.find((r) => r.id === id);
    if (!row) return;
    set({
      ...s,
      name: s.name || (s.mode === "INDIVIDUAL" ? row.name : ""),
      code: s.code || (s.mode === "INDIVIDUAL" ? row.code : ""),
      components: [...s.components, { subject_id: id, subject_name: row.name }],
    });
  }
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Exam subject name
          <input
            className="input-field"
            required
            maxLength={150}
            value={s.name}
            onChange={(e) => set({ ...s, name: e.target.value })}
          />
        </label>
        <label>
          Subject code
          <input
            {...codeProps}
            className="input-field uppercase"
            value={s.code}
            onChange={(e) => set({ ...s, code: e.target.value })}
          />
        </label>
      </div>
      <label>
        Calculation method
        <select className="input-field" value={s.mode} onChange={(e) => set({ ...s, mode: e.target.value })}>
          {Object.entries(modes).map(([id, [title]]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-slate-600">{modes[s.mode][1]}</p>
      {s.components.map((c, i) => {
        const update = (next) => set({ ...s, components: s.components.map((r, j) => (i === j ? next : r)) });
        return (
          <div key={c.subject_id} className="space-y-3 rounded-xl bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <strong>
                {subjects.find((r) => r.id === c.subject_id)?.name || c.subject_name + " (unavailable)"}
              </strong>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => set({ ...s, components: s.components.filter((_, j) => i !== j) })}
              >
                Remove component
              </button>
            </div>
            {!shared && <Maximum item={c} set={update} grades={grades} />}
            {weighted && (
              <label>
                Weight (%)
                <input
                  {...numeric}
                  max="100"
                  value={c.weight_percentage ?? ""}
                  onChange={(e) => update({ ...c, weight_percentage: e.target.value })}
                />
              </label>
            )}
          </div>
        );
      })}
      {s.components.length < (s.mode === "INDIVIDUAL" ? 1 : 20) && (
        <label>
          Add teaching subject
          <select className="input-field" value="" onChange={(e) => add(e.target.value)}>
            <option value="">Choose an unused subject</option>
            {subjects
              .filter((row) => !used.has(row.id))
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} · {row.code}
                </option>
              ))}
          </select>
        </label>
      )}
      {shared && <Maximum item={s} set={set} grades={grades} />}
      {weighted && (
        <div className="rounded-xl bg-slate-50 p-3">
          <progress
            aria-label="Combined weight"
            className="w-full accent-teal-700"
            value={weightTotal(s.components)}
            max={100}
          />
          <p className="font-semibold">{weightTotal(s.components)}% of 100% allocated</p>
        </div>
      )}
      {s.mode === "COMBINED" && (
        <p className="text-sm">
          Base total · {s.components.reduce((sum, c) => sum + Number(c.maximum_marks || 0), 0).toFixed(2)}{" "}
          marks
        </p>
      )}
      <TemplateExaminers scope={scope} grades={grades} subject={s} set={set} />
    </>
  );
}

export default function TemplateEditor({ scope, config, source, grades, close, saved, reload }) {
  const [draft, set] = useState(() => draftOf(source));
  const [discard, confirm] = useState(false);
  const catalog = useQuery({
    queryKey: [...scope, "subjects"],
    queryFn: () => allPages(teachingApi.subjects, { is_active: true }),
    retry: false,
  });
  const subjects = catalog.data?.filter((s) => s.is_active) || [];
  const used = new Set(draft.subjects.flatMap((s) => s.components.map((c) => c.subject_id)));
  const change = (rows) => set({ ...draft, subjects: rows });
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (body) =>
      source ? templatesApi.revise(source.template_id, body) : templatesApi.create(body),
    onSuccess: saved,
  });
  const error = draftError(draft, subjects, grades);
  const stale = mutation.error?.status === 409;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          !e.currentTarget.querySelector("dialog[open]") &&
          !(stale && source) &&
          !error &&
          catalog.isSuccess &&
          !mutation.isPending
        )
          mutation.mutate(toPayload(draft, config, source));
      }}
    >
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4 text-sm">
        <div className="settings-box space-y-3">
          <p className="exam-kicker">
            {config.division_name} · {config.level.replaceAll("_", " ")}
          </p>
          <h2>{source ? "New version · v" + (source.version + 1) : "New template"}</h2>
          <p>
            Uses division settings v{config.version}. Saving a template does not create a live examination.
          </p>
          {source && source.configuration_id !== config.id && (
            <p className="rounded-lg bg-amber-50 p-3">
              The grading configuration has changed since v{source.version}. This revision uses the current
              grading bands.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Template name
              <input
                className="input-field"
                required
                maxLength={150}
                value={draft.name}
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              Template code
              <input
                {...codeProps}
                className="input-field uppercase"
                disabled={!!source}
                value={draft.code}
                onChange={(e) => set({ ...draft, code: e.target.value })}
              />
            </label>
          </div>
          <p className="text-xs text-slate-600">
            Codes start with a letter or digit. Use letters, numbers, hyphens and underscores.
          </p>
          <Notice query={catalog} />
        </div>
        {draft.subjects.map((s, i) => (
          <section className="settings-box space-y-3" key={i}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>Subject {i + 1}</h2>
              <div className="flex flex-wrap gap-2">
                {i > 0 && (
                  <button
                    className="btn-secondary"
                    type="button"
                    onClick={() => {
                      const rows = [...draft.subjects];
                      rows.splice(i, 1);
                      rows.splice(i - 1, 0, s);
                      change(rows);
                    }}
                  >
                    Move up
                  </button>
                )}
                {draft.subjects.length > 1 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => change(draft.subjects.filter((_, j) => j !== i))}
                  >
                    Remove subject
                  </button>
                )}
              </div>
            </div>
            <SubjectEditor
              subject={s}
              set={(next) => change(draft.subjects.map((r, j) => (i === j ? next : r)))}
              {...{ scope, grades, subjects, used }}
            />
          </section>
        ))}
        {draft.subjects.length < 50 && (
          <button
            className="btn-secondary w-full"
            type="button"
            onClick={() => change([...draft.subjects, blankSubject()])}
          >
            + Add exam subject
          </button>
        )}
        <div className="settings-box space-y-3">
          <strong>
            {draft.subjects.length} exam subjects · {used.size} teaching subjects
          </strong>
          <label className="block">
            Reason for change
            <textarea
              required
              maxLength={500}
              className="input-field"
              value={draft.reason || ""}
              onChange={(e) => set({ ...draft, reason: e.target.value })}
            />
          </label>
          {error && (
            <p role="status" className="text-amber-900">
              {error}
            </p>
          )}
          {mutation.isError && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">
              {mutation.error.message}
              {mutation.error.details?.issues?.map((issue, i) => (
                <p key={i}>
                  {issue.field} · {issue.message}
                </p>
              ))}
              {stale && (
                <button className="btn-secondary mt-2" type="button" onClick={() => confirm("reload")}>
                  Reload latest
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => confirm("cancel")}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!catalog.isSuccess || !!error || mutation.isPending || !!(stale && source)}
            >
              {mutation.isPending ? "Saving…" : source ? "Save new version" : "Save template"}
            </button>
          </div>
        </div>
      </fieldset>
      {discard && (
        <Dialog title="Discard unsaved changes?" onClose={() => confirm(false)}>
          <button type="button" className="btn-secondary" onClick={() => confirm(false)}>
            Keep editing
          </button>{" "}
          <button type="button" className="btn-danger" onClick={discard === "reload" ? reload : close}>
            Discard draft
          </button>
        </Dialog>
      )}
    </form>
  );
}
