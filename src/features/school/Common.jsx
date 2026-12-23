import Modal from "../../components/ui/Dialog";
import { useIsMutating } from "@tanstack/react-query";
import { useState } from "react";
import { useSchool, useSave, usePlacement } from "./useSchool";
import { ErrorMessage } from "../academic/AcademicCommon";

export function Panel({ title, children, action }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      <div className="p-5 space-y-4 text-sm text-slate-700">{children}</div>
    </section>
  );
}
export function Load({ query, children, empty = "No records yet." }) {
  if (query.isError)
    return (
      <div>
        <ErrorMessage error={query.error} />
        <button className="btn-secondary" onClick={() => query.refetch()} type="button">
          Retry
        </button>
      </div>
    );
  if (!query.data) return <p role="status">Loading…</p>;
  if (Array.isArray(query.data) && !query.data.length)
    return <p className="py-5 text-center text-slate-500">{empty}</p>;
  return children(query.data);
}
export function Field({ label, options, optional = false, ...props }) {
  const shared = { required: !optional, className: "input-field mt-1", ...props };
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      {options ? (
        <select {...shared}>
          <option value="">{optional ? "Automatic / leave blank" : "Select…"}</option>
          {options.map((x) => {
            const item = typeof x === "string" ? { id: x, name: x.replaceAll("_", " ") } : x;
            return (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            );
          })}
        </select>
      ) : (
        <input {...shared} />
      )}
    </label>
  );
}
export function Check({ label, ...props }) {
  return (
    <label className="flex gap-2 items-start py-1">
      <input type="checkbox" className="mt-1 accent-blue-700" {...props} />
      {label}
    </label>
  );
}
export function SaveForm({ children, submit, label, disabled, after, confirm }) {
  const mutation = useSave();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (disabled || mutation.isPending || (confirm && !window.confirm(confirm))) return;
        const data = new FormData(form);
        mutation.mutate(() => submit(Object.fromEntries(data), data), { onSuccess: (r) => after?.(r, form) });
      }}
    >
      <fieldset disabled={mutation.isPending} className="space-y-3">
        {children}
        <ErrorMessage error={mutation.error} />
        <button className="btn-primary" disabled={disabled || mutation.isPending}>
          {mutation.isPending ? "Saving…" : label}
        </button>
      </fieldset>
    </form>
  );
}
export function Picker({ kind, parent, filter = () => true, format = (x) => x.name, ...props }) {
  const query = useSchool("@" + kind, parent);
  return (
    <Load query={query}>
      {(rows) => (
        <Field
          {...props}
          options={rows
            .filter((x) => x.is_active !== false && filter(x))
            .map((x) => ({ id: x.id, name: format(x) }))}
        />
      )}
    </Load>
  );
}
export function PlanPicker({ plans, ...props }) {
  return (
    <Field
      label="Enrollment plan"
      name="plan_id"
      options={plans.map((p) => ({
        id: p.id,
        name: [p.grade, p.term, p.curriculum, p.id.slice(0, 6)].join(" · "),
      }))}
      {...props}
    />
  );
}
export function ClassChoice({ plan, ...props }) {
  const choice = usePlacement(plan);
  return <Placement choice={choice} exception {...props} />;
}
export function Placement({ choice: { items, error }, exception = false, ...props }) {
  if (error) return <ErrorMessage error={error} />;
  if (!items) return <p>Checking classes…</p>;
  if (items.length === 0) return <p role="alert">No active class for this grade and year.</p>;
  if (items.length === 1)
    return <p className="rounded-lg bg-blue-50 p-3">Class assigned automatically · {items[0].name}</p>;
  return (
    <>
      <Field label="Stream override (optional)" name="class_id" optional options={items} {...props} />
      {!exception && <Balance />}
    </>
  );
}
export function Balance() {
  return (
    <Field
      label="Automatic allocation"
      name="balance"
      defaultValue="SIZE"
      options={[
        { id: "SIZE", name: "Smallest class" },
        { id: "GENDER", name: "Balance by gender" },
        { id: "MARKS", name: "Balance by marks" },
      ]}
    />
  );
}
export function Pager({ page, setPage, count }) {
  return (
    <div className="flex items-center justify-end gap-3">
      <button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
        Previous
      </button>
      Page {page}
      <button className="btn-secondary" disabled={count < 20} onClick={() => setPage(page + 1)}>
        Next
      </button>
    </div>
  );
}
export function List({ path, values, filter, children }) {
  const [status, setStatus] = useState(""),
    [page, setPage] = useState(1);
  const query = useSchool(path + "?page=" + page + "&limit=20" + (status ? "&" + filter + "=" + status : ""));
  return (
    <>
      <label className="block max-w-xs">
        Filter by {filter}
        <select
          className="input-field"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All</option>
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <Load query={query} empty="No matching records.">
        {children}
      </Load>
      <Pager page={page} setPage={setPage} count={query.data?.length ?? 0} />
    </>
  );
}

export function Dialog({ onClose, ...props }) {
  const busy = useIsMutating({ mutationKey: ["school"] }) > 0;
  return (
    <Modal
      {...props}
      onClose={onClose}
      busy={busy}
      headerAction={
        <button type="button" disabled={busy} onClick={onClose} className="btn-secondary">
          Close
        </button>
      }
    />
  );
}
