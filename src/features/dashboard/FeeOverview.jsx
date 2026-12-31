import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useSchool } from "../school/useSchool";
import { percentage } from "./analytics";
import { money } from "../school/financeFormat";

export default function FeeOverview({ term }) {
  const [scope, setScope] = useState("all");
  const current = scope === "current" && term?.id;
  const query = useSchool("finance/summary" + (current ? "?term_id=" + encodeURIComponent(term.id) : ""));
  const [category, setCategory] = useState("");
  const groups = query.data?.by_kind ?? [];
  const totals = category ? groups.find((row) => row.kind === category) : query.data?.totals;
  const paid = totals ? BigInt(totals.billed) - BigInt(totals.invoice_outstanding ?? totals.outstanding) : 0n;
  const covered = totals ? percentage(paid, totals.billed) : 0;

  return (
    <section
      aria-label="Fee overview"
      className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">Fee overview</h2>
        <select
          aria-label="Fee reporting period"
          value={current ? "current" : "all"}
          onChange={(event) => setScope(event.target.value)}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="all">All terms</option>
          {term?.id && <option value="current">Current term</option>}
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
        {[
          ["", "All fees"],
          ["SCHOOL", "School"],
          ["EXAM", "Exam"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={category === key}
            onClick={() => setCategory(key)}
            className="min-h-11 flex-1 rounded-lg px-2 text-sm font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm"
          >
            {label}
          </button>
        ))}
      </div>
      {query.isLoading ? (
        <p role="status" className="py-6 text-sm text-slate-500">
          Loading fee balances…
        </p>
      ) : query.isError || !query.data?.totals ? (
        <p role="alert" className="py-6 text-sm text-red-700">
          Fee balances unavailable.{" "}
          <button className="underline" onClick={() => query.refetch()}>
            Retry
          </button>
        </p>
      ) : !totals || (totals.invoices === 0 && !BigInt(totals.opening_due ?? 0) && !BigInt(totals.available_credit ?? 0)) ? (
        <p className="py-6 text-sm text-slate-600">No invoices in this selection.</p>
      ) : (
        <>
          <div className="my-4 rounded-xl bg-teal-50 p-4 text-teal-950">
            <p className="text-sm font-medium">Outstanding balance</p>
            <p className="mt-1 break-words text-2xl font-bold tabular-nums">{money(totals.outstanding)}</p>
            <p className="mt-1 text-sm">
              {totals.open_invoices} of {totals.invoices} invoices open
            </p>
          </div>
          <div className="mb-3 text-xs text-slate-600">
            <p className="flex justify-between gap-2">
              <span>Invoice value settled</span>
              <strong>{covered}%</strong>
            </p>
            <div aria-hidden="true" className="my-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-teal-600" style={{ width: covered + "%" }} />
            </div>
            Includes payments, admission credits and awards.
          </div>
          <dl className="divide-y divide-slate-100 text-sm">
            {Object.entries({
              Billed: totals.billed,
              ...(totals.opening_due != null ? {
                "Opening debt included": totals.opening_due,
                "Unapplied credit": totals.available_credit,
                "Opening credit applied": totals.opening_credit,
              } : {}),
              "Net payments": totals.payments,
              "Admission credits": totals.admission_credit,
              Discounts: totals.discounts,
              Scholarships: totals.scholarships,
              "Past term arrears": totals.arrears,
            }).map(([label, amount]) => (
              <div key={label} className="flex flex-wrap justify-between gap-2 py-2">
                <dt className="text-slate-600">{label}</dt>
                <dd className="font-semibold tabular-nums text-navy-900">{money(amount)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <Link
        to="/finance"
        className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline"
      >
        Open finance <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
