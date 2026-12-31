import { useState } from "react";
import { Load, Panel } from "./Common";
import { useSchool } from "./useSchool";
import { dateTime, money } from "./financeFormat";
import Pagination from "../../components/ui/Pagination";

const path = "finance/opening-balances/batches";
function Batch({ id, open }) {
  const query = useSchool(path + "/" + id);
  return (
    <Load query={query}>
      {(b) => (
        <div className="max-h-[50vh] overflow-auto divide-y divide-slate-200">
          <p>
            Cutover {b.cutover_date} · Posted by {b.created_by} · Batch {id}
          </p>
          {b.entries.map((e) => (
            <div key={e.entry_id} className="py-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <button className="font-semibold text-teal-800 underline" onClick={() => open(e.learner_id)}>
                  {e.learner_name} · {e.admission_number}
                </button>
                <p>
                  {e.source_period} · {e.source_reference}
                </p>
              </div>
              <div>
                {e.balance_type} · {money(e.amount)}
                <p>{e.status}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Load>
  );
}
function Directory({ open }) {
  const [page, set] = useState(1);
  const [reference, filter] = useState("");
  const [selected, choose] = useState("");
  const query = useSchool(
    path + "?page=" + page + "&limit=10" + (reference ? "&reference=" + encodeURIComponent(reference) : ""),
  );
  return (
    <>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          filter(new FormData(e.currentTarget).get("reference").trim());
          set(1);
          choose("");
        }}
      >
        <input
          className="input-field min-w-0 flex-1"
          name="reference"
          aria-label="Exact batch reference"
          placeholder="Exact batch reference"
          maxLength={100}
        />
        <button className="btn-secondary">Find batch</button>
        {reference && (
          <button
            type="reset"
            className="btn-secondary"
            onClick={() => {
              set(1);
              filter("");
              choose("");
            }}
          >
            Clear
          </button>
        )}
      </form>
      <Load query={query}>
        {(data) => (
          <div className="divide-y divide-slate-200 break-words">
            <p>
              {data.total
                ? "Original batch totals include entries later reversed or replaced. Select a learner to open their account."
                : reference
                  ? "No matching batch."
                  : "No posted batches yet."}
            </p>
            {data.items.map((b) => (
              <article key={b.batch_id} className="space-y-2 py-4">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <strong>
                    {b.reference} · {b.row_count} rows
                  </strong>
                  <button
                    className="btn-secondary"
                    aria-expanded={selected === b.batch_id}
                    onClick={() => choose(selected === b.batch_id ? "" : b.batch_id)}
                  >
                    View entries
                  </button>
                </div>
                <p>
                  {dateTime(b.created_at)} · {b.source_description}
                </p>
                <p>
                  Debits {money(b.total_debits)} · Credits {money(b.total_credits)}
                </p>
                {selected === b.batch_id && <Batch id={selected} open={open} />}
              </article>
            ))}
            {data.total_pages > 1 && <Pagination meta={data} setPage={set} />}
          </div>
        )}
      </Load>
    </>
  );
}
export default function OpeningBatches({ open }) {
  const [visible, toggle] = useState(false);
  return (
    <Panel
      title="Batch history"
      action={
        <button className="btn-secondary" aria-expanded={visible} onClick={() => toggle(!visible)}>
          {visible ? "Hide batches" : "Browse batches"}
        </button>
      }
    >
      {visible ? (
        <Directory open={open} />
      ) : (
        <p>Review posted registers and corrections, including their original totals.</p>
      )}
    </Panel>
  );
}
