import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { Load } from "./Common";
import { useSchool } from "./useSchool";
import { dateTime, money, person } from "./financeFormat";
import { DocumentButton } from "./FinanceCommon";
import OpeningAction from "./OpeningAction";
import Pagination from "../../components/ui/Pagination";

const path = "finance/opening-balances/";

function MovementHistory({ entry, select }) {
  const [page, setPage] = useState(1);
  const query = useSchool(path + entry.entry_id + "/movements?page=" + page + "&limit=10");
  return (
    <Load query={query}>
      {(data) => (
        <div className="space-y-3">
          {data.items.map((m) => (
            <div className="rounded-xl bg-slate-50 p-3 space-y-2" key={m.id}>
              <strong>
                {m.kind} · {money(m.amount)}
              </strong>
              <p>
                {dateTime(m.recorded_at)} · {m.method || "Invoice"} · {m.receipt_reference || m.invoice_id}
              </p>
              {m.receipt_reference && <DocumentButton reference={m.receipt_reference} />}
              {m.reversed_at ? (
                <p className="text-red-800">
                  Reversed {dateTime(m.reversed_at)} · {m.reversal_reason}
                </p>
              ) : (
                data.entry.status === "ACTIVE" && (
                  <button
                    className="btn-secondary"
                    onClick={() => select({ entry: data.entry, action: "UNDO", movement: m })}
                  >
                    Reverse movement
                  </button>
                )
              )}
              <details>
                <summary>Movement details</summary>Record {m.id} · Recorded by {m.recorded_by}{" "}
                {m.reversed_by && " · Reversed by " + m.reversed_by}
              </details>
            </div>
          ))}
          {data.total_pages > 1 && <Pagination meta={data} setPage={setPage} />}
        </div>
      )}
    </Load>
  );
}

function History({ id, select }) {
  const [page, setPage] = useState(1);
  const [expanded, expand] = useState("");
  const query = useSchool(path + "students/" + id + "/history?page=" + page + "&limit=10");
  return (
    <Load query={query}>
      {(data) => (
        <div className="space-y-3">
          {!data.total && <p>No opening entries for this learner.</p>}
          {data.items.map((e) => (
            <article key={e.entry_id} className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  {e.reference} · {e.balance_type} {money(e.amount)}
                </strong>
                <span className="finance-status" data-state={e.status === "ACTIVE" ? "POSTED" : "CLOSED"}>
                  {e.status}
                </span>
              </div>
              <p>
                {dateTime(e.created_at)} · {e.source_period} · {e.source_reference}
              </p>
              <p>{e.source_description}</p>
              {e.reversed_at && (
                <p>
                  Reversed {dateTime(e.reversed_at)} · {e.reversal_reason}
                </p>
              )}
              <details>
                <summary className="cursor-pointer">Entry links and operators</summary>
                <p>
                  Batch {e.batch_id} · Cutover {e.cutover_date}
                </p>
                <p>Entry {e.entry_id}</p>
                {e.replaces_entry_id && <p>Replaces {e.replaces_entry_id}</p>}
                {e.replaced_by_entry_id && <p>Replaced by {e.replaced_by_entry_id}</p>}
                <p>Posted by {e.created_by}</p>
                {e.reversed_by && <p>Reversed by {e.reversed_by}</p>}
              </details>
              {e.status === "REVERSED" && !e.replaced_by_entry_id && (
                <button className="btn-secondary" onClick={() => select({ entry: e, action: "RESTORE" })}>
                  Restore balance
                </button>
              )}
              {e.movement_count > 0 && (
                <button
                  className="btn-secondary"
                  aria-expanded={expanded === e.entry_id}
                  onClick={() => expand(expanded === e.entry_id ? "" : e.entry_id)}
                >
                  Movements ({e.movement_count})
                </button>
              )}
              {expanded === e.entry_id && <MovementHistory entry={e} select={select} />}
            </article>
          ))}
          {data.total_pages > 1 && <Pagination meta={data} setPage={setPage} />}
        </div>
      )}
    </Load>
  );
}

function Ledger({ id, student, statement: { opening: entry, invoices } }) {
  const [selection, select] = useState(null);
  const [history, toggle] = useState(false);
  const [notice, notify] = useState(null);
  const debit = entry?.balance_type === "DEBIT";
  const eligible = invoices.some((i) => i.kind === "SCHOOL" && i.balance > 0);
  return (
    <section
      aria-label="Opening school fees"
      className="space-y-3 break-words rounded-2xl border border-slate-200 p-3 sm:p-5"
    >
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="text-base font-semibold">Opening school fees</h3>
        <button className="btn-secondary" aria-expanded={history} onClick={() => toggle(!history)}>
          Reconciliation history
        </button>
      </div>
      {!entry ? (
        <p>No active opening balance. Check history for reversed entries.</p>
      ) : (
        <>
          <div className="rounded-xl bg-teal-50 p-4 text-teal-950">
            <p>
              {debit
                ? "Debt remaining"
                : entry.balance_type === "CREDIT"
                  ? "Available credit"
                  : "Verified zero"}
            </p>
            <strong className="text-xl tabular-nums">{money(entry.remaining)}</strong>
            <p>
              Cutover {entry.cutover_date} · Original {money(entry.amount)} ·{" "}
              {debit ? "Collected" : "Applied"} {money(entry.used_amount)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {entry.remaining > 0 &&
              (debit || eligible ? (
                <button
                  className="btn-primary"
                  onClick={() => select({ action: debit ? "SETTLE" : "ALLOCATE", entry })}
                >
                  {debit ? "Settle opening debt" : "Apply opening credit"}
                </button>
              ) : (
                <p>No unpaid school invoice is available for this credit.</p>
              ))}
            {entry.used_amount > 0 ? (
              <p>To correct this balance, reverse active movements in reconciliation history first.</p>
            ) : (
              <>
                <button className="btn-secondary" onClick={() => select({ action: "REPLACE", entry })}>
                  Replace balance
                </button>
                <button className="btn-secondary" onClick={() => select({ action: "REVERSE", entry })}>
                  Reverse balance
                </button>
              </>
            )}
          </div>
        </>
      )}
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={notice.error ? "text-red-800" : "text-teal-800"}
        >
          {notice.text}
        </p>
      )}
      {history && <History id={id} select={select} />}
      {selection && (
        <OpeningAction
          selection={selection}
          invoices={invoices}
          student={person(student)}
          close={() => select(null)}
          notify={notify}
        />
      )}
    </section>
  );
}

export default function OpeningLedger(props) {
  const { role, user } = useAuth();
  if (!["admin", "SCHOOL_ADMIN"].includes(role)) return null;
  return <Ledger key={user?.id + ":" + props.id} {...props} />;
}
