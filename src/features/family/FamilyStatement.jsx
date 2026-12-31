import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { familyApi } from "../../api/family.api";
import Dialog from "../../components/ui/Dialog";
import { money, dateTime } from "../school/financeFormat";
import { useFamily } from "./useFamily";
import FamilyStatus from "./FamilyStatus";

function usePayer(account, id, part, load) {
  const client = useQueryClient();
  const q = useFamily([account, id, part], load);
  useEffect(() => {
    if (q.error?.status === 403) client.invalidateQueries({ queryKey: ["family", account, "dashboard"] });
  }, [client, account, q.error]);
  return q;
}

function PrintView({ account, id, close }) {
  const [frame, ready] = useState(null);
  const [failed, fail] = useState(false);
  const q = usePayer(account, id, "print", (signal) => familyApi.print(id, signal));
  return (
    <Dialog
      fullscreen
      title="Full fee statement"
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close
        </button>
      }
    >
      {!q.isSuccess ? (
        <FamilyStatus query={q} item="the printable statement" />
      ) : (
        <>
          <button
            className="btn-primary mb-3"
            disabled={!frame}
            onClick={() => {
              try {
                frame.contentWindow.print();
              } catch {
                fail(true);
              }
            }}
          >
            Print or save PDF
          </button>
          {failed && <p role="alert">Printing is unavailable. Try a desktop browser.</p>}
          <iframe
            title="Fee statement preview"
            className="h-[75dvh] w-full border"
            sandbox="allow-same-origin allow-modals"
            onLoad={(e) => ready(e.currentTarget)}
            srcDoc={q.data}
          />
        </>
      )}
    </Dialog>
  );
}

function Invoice({ row }) {
  return (
    <details className="border-t border-slate-100 py-2">
      <summary className="cursor-pointer py-2 text-sm">
        <span className="font-semibold">
          {row.examination_title || (row.kind === "EXAM" ? "Exam fees" : "School fees")}
        </span>{" "}
        · {row.term_name} {row.academic_year}
        <span className="mt-1 block pl-4 font-semibold tabular-nums text-teal-800">
          {row.status === "PAID" ? "Paid" : money(row.balance) + " due"}
        </span>
      </summary>
      <dl className="rounded-xl bg-slate-50 p-3 text-sm">
        {[
          ["Billed", "amount"],
          ["Admission credit", "admission_credit"],
          ["Opening credit applied", "opening_credit"],
          ["Payments", "payments"],
          ["Discounts", "discounts"],
          ["Scholarships", "scholarships"],
          ["Balance", "balance"],
        ].map(([name, key]) => (
          <div className="flex flex-wrap justify-between gap-2 py-1" key={key}>
            <dt>{name}</dt>
            <dd className="tabular-nums">{money(row[key])}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function FamilyStatement({ account, id }) {
  const [page, go] = useState(1);
  const [printing, show] = useState(false);
  const q = usePayer(account, id, page, (signal) => familyApi.statement(id, page, signal));
  if (!q.isSuccess) return <FamilyStatus query={q} item="the fee statement" />;
  const { summary, opening, invoices, payments, pagination } = q.data;
  const box = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4";
  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-teal-900 p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm text-teal-100">Outstanding across all terms</h3>
            <strong className="text-2xl tabular-nums">{money(summary.outstanding)}</strong>
          </div>
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 font-semibold text-teal-900"
            onClick={() => show(true)}
          >
            <Printer size={18} />
            Print statement
          </button>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/20 pt-4 lg:grid-cols-4">
          {[
            ["School fees", "school_due"],
            ["Exam fees", "exam_due"],
            ["Opening debt", "opening_debt"],
            ["Unused credit", "available_credit"],
          ].map(([label, key]) => (
            <div key={key}>
              <dt className="text-sm text-teal-100">{label}</dt>
              <dd className="break-words font-semibold tabular-nums">{money(summary[key])}</dd>
            </div>
          ))}
        </dl>
        {opening && (
          <p className="mt-4 text-sm text-teal-50">
            Opening {opening.balance_type === "CREDIT" ? "credit" : "debt"} on {opening.cutover_date} was{" "}
            {money(opening.amount)}. {money(opening.used_amount)}{" "}
            {opening.balance_type === "CREDIT" ? "applied. Unused credit is shown separately." : "collected."}
          </p>
        )}
      </section>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className={box}>
          <h3 className="mb-3 font-bold">Invoices</h3>
          {!invoices.length && <p>No invoices yet.</p>}
          {invoices.map((row, i) => (
            <Invoice row={row} key={row.created_at + i} />
          ))}
        </section>
        <section className={box}>
          <h3 className="mb-3 font-bold">Payment history</h3>
          {!payments.length && (
            <p>{page === 1 ? "No payments recorded yet." : "No payments on this page."}</p>
          )}
          {payments.map((p, i) => (
            <div key={p.verified_at + i} className="border-t border-slate-100 py-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>
                  {p.source === "ADMISSION"
                    ? "Admission"
                    : p.source === "OPENING"
                      ? "Opening debt"
                      : p.examination_title || "School fees"}
                  {p.method && " · " + p.method}
                </span>
                <span className={p.reversed_at ? "line-through" : ""}>{money(p.amount)}</span>
              </div>
              <p className="text-slate-600">
                {[p.term_name, p.academic_year, dateTime(p.verified_at)].filter(Boolean).join(" · ")}
              </p>
              {p.reversed_at && (
                <p className="font-semibold text-rose-800">Reversed · {dateTime(p.reversed_at)}</p>
              )}
            </div>
          ))}
          {(page > 1 || pagination.has_more) && (
            <nav aria-label="Payment pages" className="flex flex-wrap items-center justify-between gap-2">
              <button className="btn-secondary" disabled={page === 1} onClick={() => go(page - 1)}>
                Previous
              </button>
              <span>Page {page}</span>
              <button className="btn-secondary" disabled={!pagination.has_more} onClick={() => go(page + 1)}>
                Next
              </button>
            </nav>
          )}
        </section>
      </div>
      {printing && <PrintView account={account} id={id} close={() => show(false)} />}
    </div>
  );
}
