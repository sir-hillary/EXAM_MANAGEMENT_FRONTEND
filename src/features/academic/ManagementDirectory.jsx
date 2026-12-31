import { LayoutGrid, List, RotateCcw } from "lucide-react";
import DataTable from "../../components/ui/DataTable";
import "./management.css";

export function RecordState({ value }) {
  return (
    <span className="record-state" data-state={value?.toUpperCase()}>
      {value}
    </span>
  );
}

function Occupancy({ record }) {
  const count = record.active_learner_count;
  if (count == null || !(record.capacity > 0)) return null;
  const available = record.capacity - count;
  return (
    <div className="space-y-1 text-xs text-slate-600">
      <div className="flex justify-between gap-2">
        <span>Capacity {record.capacity}</span>
        <strong className={available > 0 ? "text-teal-700" : "text-amber-800"}>
          {available < 0
            ? -available + " over capacity"
            : available === 0
              ? "Full"
              : available + " places left"}
        </strong>
      </div>
      <progress
        aria-label="Class occupancy"
        className="w-full h-2 accent-teal-600"
        max={record.capacity}
        value={count}
      />
    </div>
  );
}

export default function ManagementDirectory({
  layout,
  meta,
  primary,
  icon: Icon,
  reset,
  showCapacity = false,
  ...table
}) {
  const [cards, setCards] = layout;
  const { columns, data, actions } = table;
  const title = columns.find((c) => c.key === primary);
  const fields = columns.filter((c) => c !== title);
  const render = (c, row) => (c.render ? c.render(row) : row[c.key]) ?? "—";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-600" aria-live="polite">
          {meta?.total == null
            ? data.length + " on this page"
            : meta.total + (Number(meta.total) === 1 ? " match" : " matches")}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {reset && (
            <button
              type="button"
              className="inline-flex gap-1 items-center text-sm text-teal-800"
              onClick={reset}
            >
              <RotateCcw size={14} />
              Reset filters
            </button>
          )}
          <div role="group" aria-label="Directory layout" className="management-switch">
            <button type="button" aria-pressed={cards} onClick={() => setCards(true)}>
              <LayoutGrid size={16} />
              Cards
            </button>
            <button type="button" aria-pressed={!cards} onClick={() => setCards(false)}>
              <List size={16} />
              List
            </button>
          </div>
        </div>
      </div>
      {!cards || !data.length ? (
        <div className="management-list">
          <DataTable {...table} />
        </div>
      ) : (
        <div className="management-grid">
          {data.map((row) => (
            <article key={row[table.keyField ?? "id"]} className="management-card">
              <header className="flex items-center gap-3">
                <span className="rounded-xl p-2.5 bg-teal-50 text-teal-800">
                  <Icon aria-hidden="true" size={20} />
                </span>
                <h3 className="font-semibold text-slate-900">{render(title, row)}</h3>
              </header>
              <dl>
                {fields.map((c) => (
                  <div key={c.key}>
                    <dt>{c.header}</dt>
                    <dd>{render(c, row)}</dd>
                  </div>
                ))}
              </dl>
              {showCapacity && <Occupancy record={row} />}
              {actions && <footer>{actions(row)}</footer>}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
