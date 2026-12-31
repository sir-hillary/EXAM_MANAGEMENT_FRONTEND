import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { configurationApi as api } from "../../api/configuration.api";
import { useSchoolName } from "../../schoolConfig";
import ConfigurationForm from "./ConfigurationForm";
import { Field } from "./ConfigurationFields";

const levels = [
  ["", "Choose a level"],
  ["ECDE", "ECDE"],
  ["LOWER_PRIMARY", "Lower Primary"],
  ["UPPER_PRIMARY", "Upper Primary"],
  ["JUNIOR_SCHOOL", "Junior School"],
  ["SENIOR_SCHOOL", "Senior School"],
];
const hex = /^#[0-9a-f]{6}$/i;
const initialColor = "#115E59";

function Color({ label, value, set }) {
  return (
    <div className="min-w-0">
      <label className="block font-medium">
        {label}
        <input
          className="input-field font-mono"
          required
          pattern="#[0-9A-Fa-f]{6}"
          value={value}
          maxLength={7}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <input
        type="color"
        aria-label={"Pick " + label.toLowerCase()}
        className="mt-1 h-11 w-full cursor-pointer"
        value={hex.test(value) ? value : initialColor}
        onChange={(e) => set(e.target.value.toUpperCase())}
      />
    </div>
  );
}

export function ReportSample({ config, name }) {
  const school = useSchoolName();
  const color = hex.test(config.primary_color) ? config.primary_color : initialColor;
  return (
    <div
      className="overflow-hidden rounded-xl border border-slate-200 bg-white text-center text-slate-900 shadow-sm"
      aria-label="Report header preview"
    >
      <div className="h-3" style={{ backgroundColor: color }} />
      <div className="space-y-1 p-4 wrap-anywhere">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">{school}</p>
        <p className="text-lg font-bold">{config.report_heading?.trim() || "Examination report"}</p>
        <p className="text-sm">{name}</p>
      </div>
      <div
        className="h-1.5"
        style={{ backgroundColor: hex.test(config.accent_color) ? config.accent_color : color }}
      />
    </div>
  );
}

function checkBands(bands) {
  const codes = new Set();
  for (const [i, b] of bands.entries()) {
    const code = b.code?.trim().toUpperCase();
    if (code && codes.has(code)) return "Each grade needs a unique code.";
    if (code) codes.add(code);
    if (i && Number.isFinite(b.minimum_percentage) && b.minimum_percentage <= bands[i - 1].minimum_percentage)
      return "Minimum percentages must increase from one band to the next.";
  }
}

export default function DivisionExamEditor({ snapshot, scope, close }) {
  const cache = useQueryClient();
  const { division, configuration: source, version } = snapshot;
  const [accent, enableAccent] = useState(!!source?.accent_color);
  const [draft, set] = useState(() => ({
    level: source?.level || "",
    primary_color: source?.primary_color || initialColor,
    accent_color: source?.accent_color || "",
    report_heading: source?.report_heading || "",
    points_enabled: source?.points_enabled ?? false,
    bands: source?.bands.length
      ? source.bands.map(({ code, label, minimum_percentage, grade_points, remarks }) => ({
          code,
          label,
          minimum_percentage,
          grade_points,
          remarks,
        }))
      : [{ minimum_percentage: 0 }, {}],
  }));
  const graded = ["JUNIOR_SCHOOL", "UPPER_PRIMARY"].includes(draft.level);
  const points = draft.level === "JUNIOR_SCHOOL" && draft.points_enabled;
  const error = graded && checkBands(draft.bands);
  const data = {
    ...draft,
    expected_version: version,
    points_enabled: points,
    bands: graded
      ? draft.bands.map((b) => ({ ...b, grade_points: points ? b.grade_points : undefined }))
      : [],
  };
  const key = [...scope, "division-exam", division.id];
  const mutation = useMutation({
    retry: false,
    mutationFn: ({ value, reason }) => api.saveDivisionExam(division.id, { ...value, reason }),
    onSuccess: async (saved) => {
      await cache.cancelQueries({ queryKey: key });
      cache.setQueryData(key, saved);
      cache.invalidateQueries({ queryKey: [...scope, "division-history", division.id] });
      cache.invalidateQueries({ queryKey: [...scope, "history"] });
      toast.success("Division settings saved · v" + saved.version);
      close();
    },
  });
  function update(index, next) {
    set({ ...draft, bands: draft.bands.map((b, i) => (i === index ? next : b)) });
  }
  return (
    <ConfigurationForm
      title={"Exam settings · " + division.name}
      data={data}
      mutation={mutation}
      invalid={!!error}
      close={close}
      submitLabel={"Save version " + (version + 1)}
      reload={() => {
        cache.invalidateQueries({ queryKey: key });
        close();
      }}
    >
      <Field label="School level" name="level" data={draft} set={set} choices={levels} required />
      <ReportSample config={draft} name={division.name} />
      <Field label="Report heading (optional)" name="report_heading" maxLength={160} data={draft} set={set} />
      <div className="grid grid-cols-2 gap-3">
        <Color
          label="Primary colour"
          value={draft.primary_color}
          set={(primary_color) => set({ ...draft, primary_color })}
        />
        <div>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={accent}
              onChange={(e) => {
                enableAccent(e.target.checked);
                set({ ...draft, accent_color: e.target.checked ? "#D97706" : "" });
              }}
            />
            Use accent
          </label>
          {accent && (
            <Color
              label="Accent colour"
              value={draft.accent_color}
              set={(accent_color) => set({ ...draft, accent_color })}
            />
          )}
        </div>
      </div>
      {draft.level && !graded && (
        <p className="rounded-xl bg-amber-50 p-3">
          Branding only. This level has no grading bands or points. Previous versions stay available.
        </p>
      )}
      {graded && (
        <>
          <h3 className="font-semibold">Grade thresholds</h3>
          {draft.level === "JUNIOR_SCHOOL" && (
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={points}
                onChange={(e) => set({ ...draft, points_enabled: e.target.checked })}
              />
              Award Junior School points
            </label>
          )}
          <p>Start at zero and enter each grade in ascending order. The last band includes 100%.</p>
          {draft.bands.map((row, i) => {
            const fields = { data: row, set: (next) => update(i, next) };
            return (
              <fieldset key={i} className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-3">
                <legend className="font-semibold">Band {i + 1}</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Field {...fields} label="Code" name="code" required maxLength={24} />
                  <Field
                    {...fields}
                    label="Minimum %"
                    type="number"
                    inputMode="decimal"
                    name="minimum_percentage"
                    min={0}
                    max={99.99}
                    step={0.01}
                    readOnly={i === 0}
                    required
                  />
                  {points && (
                    <Field
                      {...fields}
                      name="grade_points"
                      label="Points"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={999.999}
                      step={0.001}
                      required
                    />
                  )}
                  <Field {...fields} name="label" label="Label" maxLength={100} />
                </div>
                <Field {...fields} name="remarks" label="Remarks" maxLength={300} />
                {draft.bands.length > 2 && (
                  <button
                    type="button"
                    className="min-h-11 text-red-800"
                    onClick={() =>
                      set({
                        ...draft,
                        bands: draft.bands
                          .filter((_, j) => j !== i)
                          .map((b, j) => (j ? b : { ...b, minimum_percentage: 0 })),
                      })
                    }
                  >
                    Remove band {i + 1}
                  </button>
                )}
              </fieldset>
            );
          })}
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          {draft.bands.length < 100 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => set({ ...draft, bands: [...draft.bands, {}] })}
            >
              + Add band
            </button>
          )}
        </>
      )}
    </ConfigurationForm>
  );
}
