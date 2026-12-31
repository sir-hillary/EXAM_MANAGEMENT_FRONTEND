import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { configurationApi } from "../../api/configuration.api";
import { RecordPicker } from "../academic/AcademicCommon";
import Dialog from "../../components/ui/Dialog";
import ConfigurationForm from "./ConfigurationForm";
import { Field, Rows } from "./ConfigurationFields";

const button = "min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white disabled:opacity-50";

function Editor({ source, scope, close }) {
  const client = useQueryClient();
  const [data, set] = useState(() =>
    source
      ? {
          name: source.name,
          expected_version: source.version,
          division_id: source.division_id,
          effective_from: source.effective_from,
          effective_to: source.effective_to,
          bands: source.bands.map(({ code, label, minimum_percentage, grade_points, remarks }) => ({
            code,
            label,
            minimum_percentage: Number(minimum_percentage),
            grade_points: grade_points == null ? undefined : Number(grade_points),
            remarks,
          })),
        }
      : { expected_version: 0, bands: [{ minimum_percentage: 0 }, {}] },
  );
  const division = useQuery({
    queryKey: [...scope, "division-exam", data.division_id],
    queryFn: () => configurationApi.divisionExam(data.division_id),
    enabled: !!data.division_id,
    retry: false,
  });
  const eligible =
    division.isSuccess &&
    division.data?.division?.is_active &&
    division.data.configuration?.level === "JUNIOR_SCHOOL" &&
    division.data.configuration.points_enabled;
  const withPoints = data.bands.some((b) => Number.isFinite(b.grade_points));
  const refresh = () => client.invalidateQueries({ queryKey: [...scope, "scales"] });
  const mutation = useMutation({
    mutationFn: ({ value, reason }) => configurationApi.create({ ...value, reason }),
    onSuccess: () => {
      refresh();
      client.invalidateQueries({ queryKey: [...scope, "history"] });
      toast.success("Grading scale saved");
      close();
    },
  });
  return (
    <ConfigurationForm
      title={source ? "New version · " + source.name : "New grading scale"}
      submitLabel={"Create version " + (data.expected_version + 1)}
      {...{ data, mutation, close }}
      invalid={withPoints && !eligible}
      reload={() => {
        refresh();
        close();
      }}
    >
      {!source && (
        <>
          <Field data={data} set={set} label="Scale name" name="name" maxLength={100} required />
          <RecordPicker
            label="Division (optional)"
            kind="divisions"
            value={data.division_id || ""}
            onChange={(division_id) => set({ ...data, division_id })}
          />
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          data={data}
          set={set}
          type="date"
          label="Effective from"
          name="effective_from"
          required={!!data.effective_to}
        />
        <Field
          data={data}
          set={set}
          type="date"
          label="Effective to"
          name="effective_to"
          min={data.effective_from || undefined}
        />
      </div>
      <p>
        Start at 0% and increase each threshold. Use a unique code per band. Saved versions are permanent.
        Choose a version in Academic policies to use it.
      </p>
      {data.division_id && division.isError && (
        <button type="button" className="btn-secondary" onClick={() => division.refetch()}>
          Retry points eligibility
        </button>
      )}
      {!eligible && (
        <p>Points require an active Junior School division with points enabled under Division exams.</p>
      )}
      {withPoints && !eligible && (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => set({ ...data, bands: data.bands.map((b) => ({ ...b, grade_points: undefined })) })}
        >
          Remove points from this draft
        </button>
      )}
      <Rows
        title="Band"
        rows={data.bands}
        set={(bands) => set({ ...data, bands })}
        blank={{}}
        min={2}
        limit={100}
      >
        {(row, update) => (
          <>
            <Field data={row} set={update} label="Code" name="code" required maxLength={24} />
            <Field
              data={row}
              set={update}
              label="Minimum %"
              name="minimum_percentage"
              type="number"
              min={0}
              max={99.99}
              step={0.01}
              required
            />
            <Field data={row} set={update} label="Label" name="label" maxLength={100} />
            {eligible && (
              <Field
                data={row}
                set={update}
                required={withPoints}
                label="Grade points"
                name="grade_points"
                type="number"
                min={0}
                max={999.999}
                step={0.001}
              />
            )}
            <Field data={row} set={update} label="Remarks" name="remarks" maxLength={300} />
          </>
        )}
      </Rows>
    </ConfigurationForm>
  );
}

function Details({ id, scope, latest, edit, close }) {
  const detail = useQuery({ queryKey: [...scope, "scale", id], queryFn: () => configurationApi.scale(id) });
  const [score, setScore] = useState("");
  const preview = useMutation({ mutationFn: (value) => configurationApi.preview(id, value) });
  const scale = detail.data;
  return (
    <Dialog
      title={scale ? scale.name + " · v" + scale.version : "Grading scale"}
      onClose={close}
      headerAction={
        <button onClick={close} className="p-2">
          Close
        </button>
      }
    >
      {detail.isError ? (
        <button onClick={() => detail.refetch()}>Retry scale</button>
      ) : !scale ? (
        <p>Loading bands…</p>
      ) : (
        <>
          <p>
            Each band starts at the percentage shown and ends just before the next. The final band includes
            100%.
          </p>
          {scale.bands.map((b) => (
            <div key={b.code} className="border-b border-slate-200 pb-2 wrap-anywhere">
              <strong>
                {b.minimum_percentage}% · {b.code} {b.label}
              </strong>
              {b.grade_points != null && " · " + b.grade_points + " points"}
              <p>{b.remarks}</p>
            </div>
          ))}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              preview.mutate(Number(score));
            }}
          >
            <label className="block">
              Score (%)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
                className="block w-full rounded-lg border p-2"
                value={score}
                onChange={(e) => {
                  setScore(e.target.value);
                  preview.reset();
                }}
              />
            </label>
            <button className={button} disabled={preview.isPending}>
              Preview grade
            </button>
            {preview.data && (
              <p role="status">
                Grade · {preview.data.band.code} {preview.data.band.label}
              </p>
            )}
            {preview.error && <p role="alert">{preview.error.message}</p>}
          </form>
          {latest && (
            <button className="min-h-11 font-semibold text-teal-800" onClick={() => edit(scale)}>
              Create new version
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}

export default function GradingScales({ scope }) {
  const [editor, setEditor] = useState(null);
  const [selected, select] = useState(null);
  const scales = useQuery({ queryKey: [...scope, "scales"], queryFn: configurationApi.scales });
  if (scales.isError) return <button onClick={() => scales.refetch()}>Retry grading scales</button>;
  if (!scales.data) return <p>Loading grading scales…</p>;
  const latest = new Map();
  for (const s of scales.data) latest.set(s.name, Math.max(s.version, latest.get(s.name) || 0));
  return (
    <div className="space-y-4">
      <button className={button} onClick={() => setEditor({})}>
        New grading scale
      </button>
      {!scales.data.length && <p>No grading scales yet.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {scales.data.map((s) => (
          <button
            className="settings-box text-left hover:border-teal-600"
            key={s.id}
            onClick={() => select(s)}
          >
            <strong className="block wrap-anywhere">
              {s.name} · v{s.version}
            </strong>
            <span className="block text-sm text-slate-600">
              {s.effective_from || "No start date"} – {s.effective_to || "Open end"}
            </span>
            <span className="text-sm font-semibold text-teal-800">View bands and preview</span>
          </button>
        ))}
      </div>
      {selected && (
        <Details
          id={selected.id}
          scope={scope}
          latest={latest.get(selected.name) === selected.version}
          edit={(source) => {
            select(null);
            setEditor({ source });
          }}
          close={() => select(null)}
        />
      )}
      {editor && <Editor {...editor} scope={scope} close={() => setEditor(null)} />}
    </div>
  );
}
