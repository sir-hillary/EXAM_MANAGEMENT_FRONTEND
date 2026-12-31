import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import { kes } from "../payroll/model";
import { Result } from "../payroll/Common";
import { useAccounting, nairobiDate } from "./model";

function Figures({ labels, values }) {
  return (
    <dl className="divide-y divide-slate-100">
      {Object.entries(labels).map(([key, label]) => (
        <div key={key} className="flex flex-wrap justify-between gap-1 py-2">
          <dt>{label}</dt>
          <dd className="font-semibold tabular-nums">{kes(values[key])}</dd>
        </div>
      ))}
    </dl>
  );
}
function Chart({ totals }) {
  const values = [
    ["Income", totals.income, "#08746b"],
    ["Expenditure", totals.expenditure, "#b45309"],
  ];
  const max = Math.max(1, ...values.map(([, n]) => Math.abs(Number(n))));
  const negative = values.some(([, n]) => Number(n) < 0);
  return (
    <article className="settings-box space-y-3">
      <h2>Income and expenditure</h2>
      {values.map(([label, n, color]) => {
        const width = (Math.abs(Number(n)) / max) * (negative ? 50 : 100);
        return (
          <div key={label}>
            <div className="mb-2 flex flex-wrap justify-between gap-2">
              {label}
              <strong>{kes(n)}</strong>
            </div>
            <div aria-hidden="true" className="relative h-4 overflow-hidden rounded-full bg-slate-100">
              {negative && <div className="absolute inset-y-0 left-1/2 border-l border-slate-600" />}
              <div
                className="absolute h-full rounded-full"
                style={{
                  backgroundColor: color,
                  width: width + "%",
                  left: (negative ? 50 : 0) - (Number(n) < 0 ? width : 0) + "%",
                }}
              />
            </div>
          </div>
        );
      })}
      {negative && <p>Reversals can push net values below zero, shown left of centre.</p>}
    </article>
  );
}
export default function Overview({ go }) {
  const today = nairobiDate();
  const [from, setFrom] = useState(today.slice(0, 7) + "-01");
  const [to, setTo] = useState(today);
  const valid = !!from && !!to && from <= to;
  const report = useAccounting("reports", { from, to }, valid);
  const pending = useAccounting("vouchers", { status: "PENDING", page: 1, limit: 1 });
  return (
    <div className="space-y-4">
      <div className="account-fields sm:grid-cols-3">
        <label>
          From date
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Through date
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Result query={pending}>
          {(r) => (
            <button className="btn-secondary self-end" onClick={() => go("vouchers", { status: "PENDING" })}>
              Pending vouchers · {r.meta.total}
            </button>
          )}
        </Result>
      </div>
      {!valid ? (
        <p role="alert">Choose a valid date range.</p>
      ) : (
        <Result query={report}>
          {({ totals: t, expenses, petty_cash: cash }) => (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Income", t.income, ArrowDownLeft],
                  ["Expenditure", t.expenditure, ArrowUpRight],
                  ["Net cash flow", t.net_cash_flow, Scale],
                ].map(([label, value, Icon]) => (
                  <div key={label} className="settings-box">
                    <Icon className="float-right text-teal-700" size={20} />
                    <span>{label}</span>
                    <strong
                      className={
                        "mt-2 block text-lg tabular-nums " +
                        (Number(value) < 0 ? "text-red-800" : "text-slate-900")
                      }
                    >
                      {kes(value)}
                    </strong>
                  </div>
                ))}
              </div>
              <Chart totals={t} />
              <div className="grid gap-3 lg:grid-cols-2">
                <article className="settings-box">
                  <h2>Cash movements</h2>
                  <Figures
                    labels={{
                      received: "Receipts",
                      fee_reversals: "Fee reversals",
                      voucher_payments: "Voucher payments",
                      voucher_reversals: "Expense reversals",
                      payroll_paid: "Net payroll paid",
                    }}
                    values={t}
                  />
                </article>
                <article className="settings-box">
                  <h2>Petty cash reconciliation</h2>
                  <Figures
                    labels={{
                      opening: "Opening",
                      funded: "Funded",
                      returned: "Returned",
                      net_spent: "Net spent",
                      closing: "Closing",
                    }}
                    values={cash}
                  />
                </article>
              </div>
              <article className="settings-box">
                <h2>Voucher spending by department</h2>
                {expenses.length ? (
                  <ul className="divide-y divide-slate-100">
                    {expenses.map((r) => (
                      <li
                        key={[r.department_id, r.category_id, r.method].join("-")}
                        className="flex flex-wrap justify-between gap-2 py-3"
                      >
                        <span>
                          {r.department_name} · {r.category_name} · {r.method.replaceAll("_", " ")}
                        </span>
                        <strong>{kes(r.net)}</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No payments or reversals in this period.</p>
                )}
              </article>
              <p>
                Cash basis · Nairobi dates. Payroll is included once paid. Transfers within school funds are
                excluded.
              </p>
            </>
          )}
        </Result>
      )}
    </div>
  );
}
