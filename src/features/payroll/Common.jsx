import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Dialog from "../../components/ui/Dialog";
import Pagination from "../../components/ui/Pagination";
import { kes, usePayroll } from "./model";

export function ErrorText({ error }) {
  return error ? (
    <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
      {error.message}
      {error.fields?.map((f, i) => (
        <p key={i}>
          {f.field} · {f.message}
        </p>
      ))}
    </div>
  ) : null;
}
export function Result({ query, children }) {
  if (query.isError)
    return (
      <div>
        <ErrorText error={query.error} />
        <button className="btn-secondary" onClick={() => query.refetch()}>
          Retry
        </button>
      </div>
    );
  return query.data ? children(query.data) : <p role="status">Loading…</p>;
}
export function List({ path, children, empty = "No records yet." }) {
  const [page, setPage] = useState(1);
  const query = usePayroll(path, { page });
  return (
    <Result query={query}>
      {({ data, meta }) => (
        <div className="space-y-3">
          {!data.length && <p className="settings-box">{empty}</p>}
          {data.map(children)}
          <Pagination {...{ meta, page, setPage }} />
        </div>
      )}
    </Result>
  );
}
export function Person({ value, change }) {
  const staff = usePayroll("hr/staff");
  return (
    <Result query={staff}>
      {(rows) => (
        <label>
          Staff member
          <select className="input-field block" value={value} onChange={(e) => change(e.target.value)}>
            <option value="">Choose staff…</option>
            {rows.map((p) => (
              <option key={p.id} value={p.id}>
                {p.first_name} {p.last_name} · {p.staff_code}
              </option>
            ))}
          </select>
        </label>
      )}
    </Result>
  );
}
export function Amount({ label, value, change, zero = false, percent = false }) {
  return (
    <label>
      {label}
      <input
        required
        type="number"
        inputMode="decimal"
        step="0.01"
        min={zero ? "0" : "0.01"}
        max={percent ? "100" : "21474836.47"}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function Write({ title, submit, close, save, children, payment = false, ready = true, onSaved }) {
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    gcTime: 0,
    retry: false,
    onSuccess: async (data) => {
      toast.success("Payroll record saved");
      close();
      onSaved?.(data);
      await cache.invalidateQueries({ queryKey: ["payroll"] });
    },
  });
  const status = mutation.error?.status;
  const blocked = !!mutation.error && (status === 409 || status == null || status >= 500);
  return (
    <Dialog
      title={title}
      busy={mutation.isPending}
      onClose={close}
      headerAction={
        <button className="btn-secondary" disabled={mutation.isPending} onClick={close}>
          Cancel
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!mutation.isPending && !blocked && ready) mutation.mutate(new FormData(e.currentTarget));
        }}
      >
        <fieldset className="hr-fields payroll-form" disabled={mutation.isPending}>
          {children}
          {!payment && (
            <label>
              Reason
              <textarea
                name="reason"
                required
                maxLength={500}
                placeholder="Keep salary amounts and private details out of audit notes."
              />
            </label>
          )}
          <ErrorText error={mutation.error} />
          {blocked ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                cache.invalidateQueries({ queryKey: ["payroll"] });
                close();
              }}
            >
              Close and reload before retrying
            </button>
          ) : (
            <button disabled={!ready} className="btn-primary">
              {mutation.isPending ? "Saving…" : submit}
            </button>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}
export function Totals({ values }) {
  const labels = {
    gross: "Gross pay",
    deductions: "Deductions",
    net: "Net pay",
    paid: "Paid",
    outstanding: "Outstanding",
    statutory: "Statutory",
    welfare: "Welfare",
  };
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
      {Object.entries(labels)
        .filter(([k]) => values[k] != null)
        .map(([key, label]) => (
          <div key={key} className="settings-box">
            <dt className="text-xs font-medium text-slate-600">{label}</dt>
            <dd className="mt-1 font-bold text-teal-800 tabular-nums">{kes(values[key])}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Breakdown({ row }) {
  const p = row.pay;
  return (
    <div className="space-y-2 text-sm">
      <strong>
        {row.staff_name} · {row.staff_code}
      </strong>
      {row.contracts.map((c) => (
        <p key={c.id}>
          {c.job_title} · {c.department} · {c.starts_on} – {c.ends_on || "Open"}
        </p>
      ))}
      {row.issues.map((issue) => (
        <p className="text-red-800" key={issue}>
          {issue}
        </p>
      ))}
      {p && (
        <dl className="divide-y divide-slate-100">
          {[
            ["Basic salary", p.basic],
            ...p.allowances.map((l) => ["Allowance · " + l.name, l.amount]),
            ["Gross pay", p.totals.gross],
            ...p.statutory.map((l) => ["Statutory · " + l.code, l.amount]),
            ["Welfare", p.totals.welfare],
            ...p.other_deductions.map((l) => ["Deduction · " + l.name, l.amount]),
            ["Total deductions", p.totals.deductions],
            ["Net pay", p.totals.net],
          ].map(([label, value], i) => (
            <div key={i} className="flex justify-between gap-2 py-2 last:font-bold">
              <dt>{label}</dt>
              <dd>{kes(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
