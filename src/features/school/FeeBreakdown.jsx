import { percentage } from "../dashboard/analytics";
import { money } from "./financeFormat";

export default function FeeBreakdown({ totals: t }) {
  const parts = [
    ["Net payments", t.payments, "bg-teal-400"],
    ["Admission credits", t.admission_credit, "bg-sky-400"],
    ["Discounts", t.discounts, "bg-violet-400"],
    ["Scholarships", t.scholarships, "bg-pink-300"],
    ...(BigInt(t.opening_credit ?? 0) ? [["Opening credit applied", t.opening_credit, "bg-indigo-400"]] : []),
    ["Invoice outstanding", t.invoice_outstanding ?? t.outstanding, "bg-amber-400"],
  ];
  const billed = BigInt(t.billed);
  return (
    <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-6 space-y-4 tabular-nums">
      <div className="flex flex-wrap justify-between gap-3 items-end">
        <div>
          <p className="text-slate-300 text-xs uppercase tracking-widest">Balance due</p>
          <strong className="text-2xl sm:text-3xl break-words">{money(t.outstanding)}</strong>
          <p className="text-slate-300">
            Billed {money(t.billed)} · Past term arrears {money(t.arrears)}
          </p>
        </div>
        <span className="font-semibold text-teal-200">
          {billed
            ? percentage(billed - BigInt(t.invoice_outstanding ?? t.outstanding), billed) + "% settled including credits and awards"
            : "No charges billed"}
        </span>
      </div>
      {(BigInt(t.opening_due ?? 0) > 0n || BigInt(t.available_credit ?? 0) > 0n) && (
        <p>Opening debt included {money(t.opening_due)} · Unapplied credit {money(t.available_credit)}</p>
      )}
      <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-slate-700">
        {parts.map(([label, value, color]) => (
          <div key={label} className={color} style={{ width: percentage(value ?? 0, billed) + "%" }} />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {parts.map(([label, value, color]) => (
          <div key={label}>
            <dt className="text-xs text-slate-300">
              <span className={"inline-block size-2 mr-2 rounded-full " + color} />
              {label}
            </dt>
            <dd className="mt-1 font-semibold break-words">{money(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
