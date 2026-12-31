import { useState } from "react";
import { useMutation, useIsMutating } from "@tanstack/react-query";
import { Panel, Field, Picker, Load, PlanPicker, Balance } from "./Common";
import { Profile } from "./Directory";
import { useSave, useSchool } from "./useSchool";
import { school, kes } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";

const labels = { PROMOTE: "Promote", REPEAT: "Repeat", TRANSFER: "Transfer out", GRADUATE: "Graduate" };
const actions = Object.entries(labels).map(([id, name]) => ({ id, name }));
const counts = (rows) =>
  Object.keys(labels).map((action) => [action, rows.filter((r) => r.action === action).length]);

function Summary({ rows }) {
  return (
    <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-navy-900 p-3 text-white sm:grid-cols-4">
      {counts(rows).map(([key, count]) => (
        <div className="rounded-xl bg-white/10 p-3" key={key}>
          <dt className="text-xs text-slate-200">{labels[key]}</dt>
          <dd className="text-xl font-semibold">{count}</dd>
        </div>
      ))}
    </dl>
  );
}

function Capacity({ query }) {
  return (
    <Load query={query}>
      {({ classes }) => (
        <ul className="space-y-1 rounded-xl bg-slate-50 p-3">
          {classes.map((c) => (
            <li key={c.class_id} className="flex justify-between gap-2">
              <span>{c.class_name}</span>
              <strong>
                {c.available === null ? "Uncapped" : c.available === 0 ? "Full" : c.available + " free"}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </Load>
  );
}

function Decision({ student, choice, change, options, inspect }) {
  const { action } = choice;
  const eligible = options?.classes.filter((c) => c.available === null || c.available > 0) ?? [];
  return (
    <li className="rounded-xl border border-slate-200 p-3 space-y-3">
      <div className="grid items-center gap-2 sm:grid-cols-2">
        <div className="min-w-0 wrap-anywhere">
          <strong>
            {student.first_name} {student.last_name}
          </strong>
          <p>{student.admission_number}</p>
          <button type="button" className="min-h-11 text-teal-800 underline" onClick={inspect}>
            Class history & transfer
          </button>
        </div>
        <Field
          label="Exception"
          optional
          options={actions}
          value={action || ""}
          onChange={(e) => change({ action: e.target.value, reason: "" })}
        />
      </div>
      {action && (
        <>
          <Field
            label="Reason"
            maxLength={500}
            value={choice.reason}
            onChange={(e) => change({ ...choice, reason: e.target.value })}
          />
          {["PROMOTE", "REPEAT"].includes(action) ? (
            <div className="grid items-end gap-2 sm:grid-cols-2">
              <Field
                optional
                label="Change residence"
                options={["DAY", "BOARDING"]}
                value={choice.residence || ""}
                onChange={(e) => change({ ...choice, residence: e.target.value })}
              />
              {eligible.length === 1 && !choice.class_id ? (
                <p>Class assigned automatically · {eligible[0].class_name}</p>
              ) : (
                (eligible.length > 1 || choice.class_id) && (
                  <Field
                    optional
                    label="Stream override (optional)"
                    value={choice.class_id || ""}
                    options={eligible.map((c) => ({ id: c.class_id, name: c.class_name }))}
                    onChange={(e) => change({ ...choice, class_id: e.target.value })}
                  />
                )
              )}
            </div>
          ) : (
            <p className="text-amber-900">
              {action === "TRANSFER"
                ? "Leaves the school at year-end. Use Class history for a move within the grade."
                : "Moves to alumni at year-end."}{" "}
              No new placement or invoice.
            </p>
          )}
        </>
      )}
    </li>
  );
}

function Review({ snapshot, edit, finish }) {
  const save = useSave();
  const { body, preview } = snapshot;
  const rows = preview.decisions;
  const total = rows.reduce((sum, r) => sum + (r.destination?.invoice_amount ?? 0), 0);
  const [filter, setFilter] = useState("");
  return (
    <Panel title="Review year-end decisions">
      <Summary rows={rows} />
      <p>
        <strong>
          {rows.length} students · {kes(total)} in new invoices
        </strong>
      </p>
      <p>
        Commit on or after {rows[0]?.ends_on || "the final school day"}, before closing the academic year.
        Preview does not reserve seats.
      </p>
      <Field
        label="Filter decisions"
        options={[{ id: "ALL", name: "All decisions" }, ...actions]}
        value={filter || "ALL"}
        onChange={(e) => setFilter(e.target.value)}
      />
      <ol className="max-h-[48dvh] space-y-2 overflow-y-auto">
        {rows
          .filter((d) => !filter || filter === "ALL" || d.action === filter)
          .map((d) => (
            <li key={d.learner_id} className="rounded-xl bg-slate-50 p-3 space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>
                  {d.name} · {d.admission_number}
                </strong>
                <strong className="text-teal-800">{labels[d.action]}</strong>
              </div>
              {d.destination ? (
                <p>
                  {d.destination.class_name} · {d.destination.residence} · {kes(d.destination.invoice_amount)}{" "}
                  · {d.destination.starts_on}
                </p>
              ) : (
                <p>Archive without a new invoice</p>
              )}
              <p>{d.reason}</p>
            </li>
          ))}
      </ol>
      <ErrorMessage error={save.error} />
      {save.isError && <p>Check the current roster and preview again before retrying.</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <button disabled={save.isPending} className="btn-secondary" onClick={edit}>
          Edit decisions
        </button>
        <button
          className="btn-primary"
          disabled={save.isPending || save.isError}
          onClick={() => {
            if (
              !save.isPending &&
              window.confirm(
                "Apply all " +
                  rows.length +
                  " decisions, including hidden rows, and issue " +
                  kes(total) +
                  " in invoices?",
              )
            )
              save.mutate(
                () => school("promotions/commit", { ...body, preview_hash: preview.preview_hash }),
                { onSuccess: () => finish(rows) },
              );
          }}
        >
          {save.isPending ? "Committing…" : "Commit promotion"}
        </button>
      </div>
    </Panel>
  );
}

function Roster({ rows, plans, source, review, inspect, refresh }) {
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [edits, setEdits] = useState({});
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const promoteOptions = useSchool("admissions/options?plan_id=" + next, null, !!next);
  const repeatOptions = useSchool("admissions/options?plan_id=" + repeat, null, !!repeat);
  const preview = useMutation({
    mutationKey: ["promotion-preview"],
    mutationFn: (body) => school("promotions/preview", body),
    retry: false,
    gcTime: 0,
  });
  const hasExceptions = rows.some((s) => edits[s.id]?.action);
  const decisions = rows.map((s) => ({ action: edits[s.id]?.action || "PROMOTE" }));
  const visible = rows.filter(
    (s) =>
      (!only || edits[s.id]?.action) &&
      [s.first_name, s.last_name, s.admission_number]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const needsNext = decisions.some((d) => d.action === "PROMOTE");
  const needsRepeat = decisions.some((d) => d.action === "REPEAT");
  function pick(plan, action) {
    (action === "PROMOTE" ? setNext : setRepeat)(plan);
    setEdits((old) =>
      Object.fromEntries(
        Object.entries(old).map(([k, v]) => [k, v.action === action ? { ...v, class_id: "" } : v]),
      ),
    );
  }
  function submit(e) {
    e.preventDefault();
    if (preview.isPending) return;
    setError("");
    if (needsNext && !next) return setError("Select a promotion plan for the students moving up.");
    if (needsRepeat && !repeat) return setError("Select a repetition plan for students repeating the grade.");
    const exceptions = [];
    for (const s of rows) {
      const item = edits[s.id];
      if (!item?.action) continue;
      if (!item.reason.trim())
        return setError("Enter a reason for " + s.admission_number + ". Clear filters to see all students.");
      const available = (item.action === "REPEAT" ? repeatOptions : promoteOptions).data?.classes;
      if (item.class_id && !available?.some((c) => c.class_id === item.class_id && c.available !== 0))
        return setError("Review the class override for " + s.admission_number + ".");
      exceptions.push({
        learner_id: s.id,
        action: item.action,
        reason: item.reason.trim(),
        ...(item.class_id ? { class_id: item.class_id } : {}),
        ...(item.residence ? { residence: item.residence } : {}),
      });
    }
    const data = new FormData(e.currentTarget);
    const body = {
      source_class_id: source,
      next_plan_id: needsNext ? next : undefined,
      repeat_plan_id: needsRepeat ? repeat : undefined,
      balance: data.get("balance") || undefined,
      default_residence: data.get("default_residence") || undefined,
      exceptions,
    };
    preview.mutate(body, {
      onSuccess: (result) => {
        const roster = new Map(rows.map((s) => [s.id, s.placement_id]));
        if (
          !result?.preview_hash ||
          !Array.isArray(result.decisions) ||
          new Set(result.decisions.map((d) => d.learner_id)).size !== rows.length ||
          result.decisions.length !== rows.length ||
          result.decisions.some(
            (d) => !roster.has(d.learner_id) || roster.get(d.learner_id) !== d.placement_id,
          )
        ) {
          setError("Roster changed. Refresh the class before reviewing decisions.");
          return;
        }
        review({ body, preview: result });
      },
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="min-w-0 space-y-4" disabled={preview.isPending}>
        <Summary rows={decisions} />
        <p>
          Students move up by default. Select Promote for an individual override. Both plans must use the same
          term in a later academic year.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <PlanPicker
              optional
              plans={plans}
              label="Promotion plan"
              value={next}
              onChange={(e) => pick(e.target.value, "PROMOTE")}
            />
            {next && <Capacity query={promoteOptions} />}
          </div>
          <div className="space-y-2">
            <PlanPicker
              optional
              plans={plans}
              label="Repetition plan"
              value={repeat}
              onChange={(e) => pick(e.target.value, "REPEAT")}
            />
            {repeat && <Capacity query={repeatOptions} />}
          </div>
          <Balance />
          <Field
            label="Fallback for unknown residence"
            name="default_residence"
            optional
            options={["DAY", "BOARDING"]}
          />
        </div>
        <p className="rounded-xl bg-teal-50 p-3 text-teal-950">
          Leave allocation blank for school defaults. One eligible class is assigned automatically. Capacity
          is rechecked when saving.
        </p>
        <button type="button" className="btn-secondary" onClick={() => setBulk(!bulk)}>
          {bulk ? "Cancel group action" : "Graduate remaining students"}
        </button>
        {bulk && (
          <div className="space-y-2 rounded-xl bg-amber-50 p-3">
            <p>Applies to all students without exceptions, including those hidden by filters.</p>
            <Field
              label="Graduation reason"
              optional
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
            <button
              type="button"
              className="btn-secondary"
              disabled={!reason.trim()}
              onClick={() => {
                const updates = { ...edits };
                for (const s of rows)
                  if (!updates[s.id]?.action) updates[s.id] = { action: "GRADUATE", reason: reason.trim() };
                setEdits(updates);
                setBulk(false);
                setOnly(false);
                setSearch("");
              }}
            >
              Mark for graduation
            </button>
          </div>
        )}
        <Field
          label="Find a student in this class"
          optional
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" aria-pressed={only} onClick={() => setOnly(!only)}>
            {only ? "Show all decisions" : "Show exceptions only"}
          </button>
          {hasExceptions && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                if (window.confirm("Clear all individual decisions and restore automatic promotion?")) {
                  setEdits({});
                  setOnly(false);
                  setSearch("");
                  setError("");
                }
              }}
            >
              Reset exceptions
            </button>
          )}
        </div>
        <p>
          Showing {visible.length} of {rows.length} students. Preview includes the full class.
        </p>
        <ul className="max-h-[52dvh] overflow-y-auto space-y-2">
          {visible.map((s) => (
            <Decision
              key={s.id}
              student={s}
              choice={edits[s.id] || {}}
              change={(value) => setEdits({ ...edits, [s.id]: value })}
              options={(edits[s.id]?.action === "REPEAT" ? repeatOptions : promoteOptions).data}
              inspect={() => inspect(s.id)}
            />
          ))}
        </ul>
        {error && <p role="alert">{error}</p>}
        <ErrorMessage error={preview.error} />
        {(preview.isError || error) && (
          <button
            className="btn-secondary"
            type="button"
            onClick={() => {
              preview.reset();
              setError("");
              refresh();
              promoteOptions.data && promoteOptions.refetch();
              repeatOptions.data && repeatOptions.refetch();
            }}
          >
            Refresh roster and capacity
          </button>
        )}
        <button className="btn-primary w-full" disabled={bulk || preview.isPending || rows.length > 500}>
          {preview.isPending ? "Checking placements…" : "Preview promotion"}
        </button>
        {rows.length > 500 && <p role="alert">Promotion supports up to 500 open placements.</p>}
      </fieldset>
    </form>
  );
}

export default function Promotions({ plans, onArchive }) {
  const checking = useIsMutating({ mutationKey: ["promotion-preview"] }) > 0;
  const [source, setSource] = useState("");
  const [snapshot, setSnapshot] = useState(null);
  const [id, inspect] = useState(null);
  const [complete, setComplete] = useState(null);
  const roster = useSchool("@classLearners", source, !!source && !complete);
  if (complete)
    return (
      <Panel title="Year-end changes saved">
        <Summary rows={complete} />
        <p role="status">Applied all {complete.length} decisions.</p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-primary"
            onClick={() => {
              setSource("");
              setComplete(null);
            }}
          >
            Choose another class
          </button>
          <button className="btn-secondary" onClick={onArchive}>
            Open alumni
          </button>
        </div>
      </Panel>
    );
  return (
    <>
      {snapshot && (
        <Review
          snapshot={snapshot}
          edit={() => {
            setSnapshot(null);
            roster.refetch();
          }}
          finish={setComplete}
        />
      )}
      <div hidden={!!snapshot}>
        <Panel title="Year-end promotion">
          <Picker
            kind="classes"
            disabled={checking}
            filter={(c) => c.year_status !== "CLOSED"}
            label="Current class"
            format={(c) => [c.academic_year_code, c.grade_code, c.name].filter(Boolean).join(" · ")}
            value={source}
            onChange={(e) => {
              if (!source || window.confirm("Discard this class draft and switch classes?"))
                setSource(e.target.value);
            }}
          />
          {source && (
            <Load query={roster} empty="No open placements in this class.">
              {(rows) => (
                <Roster
                  key={source}
                  rows={rows}
                  plans={plans}
                  source={source}
                  review={setSnapshot}
                  inspect={inspect}
                  refresh={roster.refetch}
                />
              )}
            </Load>
          )}
        </Panel>
      </div>
      {id && <Profile id={id} plans={plans} initialTab="Enrollments" close={() => inspect(null)} />}
    </>
  );
}
