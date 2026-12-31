import { useState } from "react";
import { Result } from "../payroll/Common";
import { kes } from "../payroll/model";
import Pagination from "../../components/ui/Pagination";
import { useAccounting } from "./model";

export function Records({ path, filters = {}, children }) {
  const [page, setPage] = useState(1);
  const query = useAccounting(path, { ...filters, page, limit: 12 });
  return (
    <Result query={query}>
      {({ data, meta }) => (
        <div className="space-y-3">
          {!data.length && <p className="settings-box">No matching records.</p>}
          <div className="grid gap-3 lg:grid-cols-2">{data.map(children)}</div>
          <Pagination {...{ page, setPage, meta }} />
        </div>
      )}
    </Result>
  );
}

export function Picker({ resource, label, name, optional = false, filter = false }) {
  const query = useAccounting("options/" + resource);
  return (
    <Result query={query}>
      {(data) => {
        const rows = data.filter((r) => filter || r.is_active);
        return (
          <label>
            {label}
            <select required={!optional} name={name} defaultValue="">
              <option value="">{filter ? "All" : optional ? "None" : "Select…"}</option>
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.is_active ? "" : " · Inactive"}
                </option>
              ))}
            </select>
            {!filter && !rows.length && (
              <small>
                No active {resource}.{" "}
                {resource === "departments" ? "Manage in Staff & HR." : "Manage in Directory."}
              </small>
            )}
          </label>
        );
      }}
    </Result>
  );
}
export function EventCard({ event: e, showVoucher }) {
  return (
    <article className="settings-box space-y-1 text-sm">
      <strong>
        {e.kind} · {kes(e.amount)}
      </strong>
      <p>
        {e.occurred_on} · {e.method.replaceAll("_", " ")}
      </p>
      <p>Reference · {e.reference}</p>
      <p>{e.reason}</p>
      {showVoucher && e.voucher_id && (
        <button className="btn-secondary" onClick={() => showVoucher(e.voucher_id)}>
          View voucher
        </button>
      )}
      <details>
        <summary>Record details</summary>
        <p>Recorded by {e.recorded_by}</p>
        {e.voucher_id && <p>Voucher ID · {e.voucher_id}</p>}
      </details>
    </article>
  );
}

export function Audit({ id }) {
  return (
    <Records path="history" filters={id ? { entity_id: id } : {}}>
      {(r) => (
        <article key={r.id} className="settings-box space-y-2 text-sm">
          <strong>{r.action.replaceAll("_", " ")}</strong>
          <p>{new Date(r.occurred_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT</p>
          {r.metadata?.amount != null && <p>{kes(r.metadata.amount)}</p>}
          {r.metadata?.reason && <p>{r.metadata.reason}</p>}
          <details>
            <summary>Audit details</summary>
            <p>Actor · {r.actor_user_id}</p>
            <p>
              {r.entity_type} · {r.entity_id}
            </p>
            {Object.entries(r.metadata || {})
              .filter(([k]) => !["amount", "reason"].includes(k))
              .map(([k, v]) => (
                <p key={k}>
                  {k.replaceAll("_", " ")} · {String(v)}
                </p>
              ))}
          </details>
        </article>
      )}
    </Records>
  );
}

export function Filtered({ path, children, extra, initial = {} }) {
  const [filters, set] = useState(initial);
  const [selection, setSelection] = useState(initial.status || "");
  const isVoucher = path === "vouchers";
  const budget = path === "budgets";
  return (
    <div className="space-y-3">
      <details className="settings-box" open={!!initial.status || undefined}>
        <summary>Filters{Object.keys(filters).length ? " · " + Object.keys(filters).length : ""}</summary>
        <form
          className="account-fields mt-2 sm:grid-cols-2 lg:grid-cols-3"
          onReset={() => {
            set({});
            setSelection("");
          }}
          onSubmit={(e) => {
            e.preventDefault();
            set(
              Object.fromEntries(
                [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v),
              ),
            );
          }}
        >
          {!budget && (
            <>
              <label>
                Exact reference
                <input name="reference" maxLength={100} />
              </label>
              <label>
                {isVoucher ? "Voucher status" : "Event kind"}
                <select
                  value={selection}
                  onChange={(e) => setSelection(e.target.value)}
                  name={isVoucher ? "status" : "kind"}
                >
                  <option value="">All</option>
                  {(isVoucher
                    ? ["PENDING", "APPROVED", "REJECTED", "CANCELLED", "PAID", "REVERSED"]
                    : ["FUND", "RETURN", "PAYMENT", "REVERSAL"]
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                From
                <input type="date" name="from" />
              </label>
              <label>
                Through
                <input type="date" name="to" />
              </label>
            </>
          )}
          {(isVoucher || budget) && (
            <Picker filter optional resource="departments" name="department_id" label="Department" />
          )}
          {isVoucher && (
            <>
              <Picker filter optional resource="categories" name="category_id" label="Category" />
              <Picker filter optional resource="suppliers" name="supplier_id" label="Supplier" />
            </>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <button className="btn-primary">Apply filters</button>
            <button className="btn-secondary" type="reset">
              Clear
            </button>
          </div>
        </form>
      </details>
      {extra}
      {filters.from && filters.to && filters.from > filters.to ? (
        <p role="alert">End date must follow the start date.</p>
      ) : (
        <Records key={JSON.stringify(filters)} path={path} filters={filters}>
          {children}
        </Records>
      )}
    </div>
  );
}
