import { useState, useRef, useLayoutEffect } from "react";
import { RefreshCw } from "lucide-react";
import { useSchool } from "../school/useSchool";
import { money } from "../school/financeFormat";
import { dailySeries, dayLabel, nairobiDay, percentage, shiftDay } from "./analytics";

function Values({ row }) {
  return (
    <dl className="grid gap-2 grid-cols-1 min-[400px]:grid-cols-3 text-sm tabular-nums">
      {Object.entries({ Received: "received", Reversed: "reversed", Net: "net" }).map(([label, field]) => (
        <div key={field} className="flex justify-between gap-2 min-[400px]:block">
          <dt className="text-xs text-slate-600">{label}</dt>
          <dd className="font-semibold text-navy-950 break-words">{money(row[field])}</dd>
        </div>
      ))}
    </dl>
  );
}

function Bars({ points }) {
  const [chosen, choose] = useState(null);
  const strip = useRef(null);
  useLayoutEffect(() => {
    if (strip.current) strip.current.scrollLeft = strip.current.scrollWidth;
  }, [points.length]);
  const peak = points.reduce((max, p) => [p.received, p.reversed].reduce((a, b) => (a > b ? a : b), max), 0n);
  if (!peak)
    return (
      <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
        No receipts or reversals in this period.
      </p>
    );
  const selected = points.find((p) => p.day === chosen) ?? points.findLast((p) => p.received || p.reversed);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span>
          <span className="inline-block size-2 rounded-full bg-teal-600" /> Received
        </span>
        <span>
          <span className="inline-block size-2 rounded-full bg-amber-500" /> Reversed
        </span>
        <span className="ml-auto">Peak {money(peak)}</span>
      </div>
      <div
        ref={strip}
        role="group"
        aria-label="Daily receipts and reversals"
        className="flex gap-0.5 overflow-x-auto overscroll-x-contain pb-1"
      >
        {points.map((p) => (
          <button
            key={p.day}
            type="button"
            aria-pressed={selected.day === p.day}
            aria-label={
              dayLabel(p.day) +
              ", received " +
              money(p.received) +
              ", reversed " +
              money(p.reversed) +
              ", net " +
              money(p.net)
            }
            onClick={() => choose(p.day)}
            onFocus={() => choose(p.day)}
            className="min-w-11 flex-1 rounded-lg py-2 text-xs text-slate-600 hover:bg-slate-100 aria-pressed:bg-teal-50 aria-pressed:font-semibold aria-pressed:text-teal-900 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
          >
            <span
              aria-hidden="true"
              className="mb-2 flex h-28 items-end justify-center gap-0.5 border-b border-slate-200"
            >
              {[p.received, p.reversed].map((value, i) => (
                <span
                  key={i}
                  className={"w-2.5 rounded-t " + (i ? "bg-amber-500" : "bg-teal-600")}
                  style={{ height: percentage(value, peak) + "%", minHeight: value ? 2 : 0 }}
                />
              ))}
            </span>
            {dayLabel(p.day)}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="rounded-xl bg-slate-50 p-3">
        <p className="mb-2 text-sm font-semibold">{dayLabel(selected.day)} · Daily breakdown</p>
        <Values row={selected} />
      </div>
    </>
  );
}

export default function CollectionsChart() {
  const [days, setDays] = useState(7);
  const [kind, setKind] = useState("");
  const today = nairobiDay();
  const from = shiftDay(today, 1 - days);
  const path = "finance/collections?from=" + from + "&to=" + today + (kind ? "&kind=" + kind : "");
  const query = useSchool(path);
  return (
    <section
      aria-label="Collections trend"
      className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">Collections trend</h2>
          <p className="text-xs text-slate-600">
            {dayLabel(from)} – {dayLabel(today)} · Nairobi
          </p>
        </div>
        <button
          aria-label="Refresh collections"
          className="btn-secondary min-h-11"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1">
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={days === n}
              onClick={() => setDays(n)}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm"
            >
              {n} days
            </button>
          ))}
        </div>
        <select
          aria-label="Collections category"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All fees</option>
          <option value="SCHOOL">School fees</option>
          <option value="EXAM">Exam fees</option>
        </select>
      </div>
      {query.isLoading ? (
        <p role="status">Loading collections…</p>
      ) : query.isError || !query.data?.totals || !Array.isArray(query.data.daily) ? (
        <p role="alert" className="text-sm text-red-700">
          Collections unavailable.{" "}
          <button className="underline" onClick={() => query.refetch()}>
            Retry collections
          </button>
        </p>
      ) : (
        <>
          <Values row={query.data.totals} />
          <Bars key={path} points={dailySeries(query.data.daily, from, days)} />
        </>
      )}
    </section>
  );
}
