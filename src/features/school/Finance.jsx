import ReportTable from "./ReportTable.jsx";
import MpesaHistory from "./MpesaHistory";
import FeeReminders from "./FeeReminders";
import { useState } from "react";
import Tabs from "../../components/ui/Tabs";
import { Panel, Field, Load } from "./Common";
import { useSchool } from "./useSchool";
import { money, person, dateTime } from "./financeFormat";
import { Metrics, Receipts, TermScope } from "./FinanceCommon";
import Billing from "./FinanceBilling";
import Account from "./FinanceAccount";

const tabs = [
  "Balances",
  "Student account",
  "Bulk invoices",
  "Collections",
  "Receipts",
  "M-Pesa",
  "Reminders",
  "Audit",
].map((label) => ({ key: label, label }));
const endpoints = {
  Balances: "invoices",
  Collections: "collections",
  Receipts: "transactions",
  Audit: "audit",
};
function queryPath(endpoint, params) {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  return "finance/" + endpoint + (search.size ? "?" + search : "");
}
function Overview({ filters }) {
  const q = useSchool(queryPath("summary", filters));
  return (
    <Panel title="Invoice overview">
      <Load query={q}>
        {({ totals: t, by_kind }) => (
          <>
            <Metrics
              values={{
                Billed: t.billed,
                "Net payments": t.payments,
                Outstanding: t.outstanding,
                "Past term arrears": t.arrears,
              }}
            />
            <p>
              {t.learners} students · {t.open_invoices} open of {t.invoices} invoices. Admission credits and
              awards reduce balances separately from payments.
            </p>
            <ReportTable
              rows={by_kind}
              columns={{
                Category: (r) => r.kind,
                Billed: (r) => money(r.billed),
                "Admission credits": (r) => money(r.admission_credit),
                Payments: (r) => money(r.payments),
                Discounts: (r) => money(r.discounts),
                Scholarships: (r) => money(r.scholarships),
                Outstanding: (r) => money(r.outstanding),
                Arrears: (r) => money(r.arrears),
              }}
            />
          </>
        )}
      </Load>
    </Panel>
  );
}
function Report({ tab, open }) {
  const [filters, set] = useState({});
  const [page, go] = useState(1);
  const invoices = tab === "Balances",
    cash = tab === "Collections",
    audit = tab === "Audit";
  const change = (patch) => {
    set({ ...filters, ...patch });
    go(1);
  };
  const field = (name, label, options, type = "text") => (
    <Field
      optional
      label={label}
      options={options}
      type={type}
      value={filters[name] || ""}
      onChange={(e) => change({ [name]: e.target.value })}
    />
  );
  const q = useSchool(queryPath(endpoints[tab], cash ? filters : { ...filters, page, limit: 25 }));
  const summary = Object.fromEntries(
    Object.entries(filters).filter(([k]) => ["academic_year_id", "class_id", "term_id", "kind"].includes(k)),
  );
  const columns = invoices
    ? {
        Student: (r) => (
          <button className="font-medium text-blue-700 underline" onClick={() => open(r.learner_id)}>
            {person(r)}
          </button>
        ),
        Class: (r) => r.class_name,
        Term: (r) => r.term_name,
        Charge: (r) => r.examination_title || r.kind,
        Status: (r) => (r.in_arrears ? <span className="text-red-700">{r.status} · Arrears</span> : r.status),
        Billed: (r) => money(r.amount),
        Outstanding: (r) => money(r.balance),
      }
    : audit
      ? {
          "Time (Nairobi)": (r) => dateTime(r.occurred_at),
          Action: (r) => r.action,
          Record: (r) => r.entity_type,
          Details: (r) => (
            <details>
              <summary className="cursor-pointer text-blue-700">Event details</summary>
              <p>Actor {r.actor_user_id}</p>
              <p>Record {r.entity_id}</p>
              <pre className="max-w-sm whitespace-pre-wrap break-all">
                {JSON.stringify(r.metadata, null, 2)}
              </pre>
            </details>
          ),
        }
      : null;
  return (
    <>
      <Panel
        title={invoices ? "Reporting scope" : "Report filters"}
        action={
          <button
            className="btn-secondary"
            onClick={() => {
              set({});
              go(1);
            }}
          >
            Reset filters
          </button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {invoices ? (
            <TermScope value={filters} change={change} />
          ) : (
            <>
              {field("from", "From (Nairobi)", null, "date")}
              {field("to", "Through (Nairobi)", null, "date")}
            </>
          )}
          {!audit && field("kind", "Category", ["SCHOOL", "EXAM"])}
          {!audit && !invoices && (
            <>
              {field("source", "Source", ["ADMISSION", "PAYMENT"])}
              {field("method", "Payment method", ["CASH", "BANK", "MPESA"])}
            </>
          )}
          {tab === "Receipts" && field("receipt_reference", "Exact receipt reference")}
        </div>
        {!invoices && (
          <p>
            {cash
              ? "Receipts and reversals are counted on their own dates."
              : audit
                ? "Fee, enrollment and admission receipt events."
                : "Dates filter verification time. Open downloaded HTML files to print or save as PDF."}
          </p>
        )}
      </Panel>
      {invoices && <Overview filters={summary} />}
      <Panel
        title={invoices ? "Invoice directory" : tab}
        action={
          <button className="btn-secondary" disabled={q.isFetching} onClick={() => q.refetch()}>
            Refresh list
          </button>
        }
      >
        {invoices && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {field("search", "Student name or admission number")}
              {field("status", "Invoice status", ["PAID", "PARTIAL", "UNPAID"])}
              <label className="self-center">
                <input
                  type="checkbox"
                  checked={!!filters.arrears}
                  onChange={(e) => change({ arrears: e.target.checked ? "true" : "" })}
                />{" "}
                Past term arrears only
              </label>
            </div>
            <p>These filters apply to the directory only. Select a student to manage their account.</p>
          </>
        )}
        <Load query={q}>
          {(data) =>
            cash ? (
              <>
                <Metrics
                  values={{
                    Received: data.totals.received,
                    Reversed: data.totals.reversed,
                    Net: data.totals.net,
                  }}
                />
                <ReportTable
                  rows={data.daily}
                  columns={{
                    Date: (r) => r.day,
                    Category: (r) => r.kind,
                    Source: (r) => r.source,
                    Method: (r) => r.method,
                    Received: (r) => money(r.received),
                    Reversed: (r) => money(r.reversed),
                    Net: (r) => money(r.net),
                  }}
                />
              </>
            ) : (
              <>
                {columns ? (
                  <ReportTable rows={data.items} columns={columns} />
                ) : (
                  <Receipts rows={data.items} directory />
                )}
                <div className="flex flex-wrap items-center gap-3 justify-end">
                  <span>
                    {data.total} records · Page {page} of {Math.max(1, data.total_pages)}
                  </span>
                  <button className="btn-secondary" disabled={page === 1} onClick={() => go(page - 1)}>
                    Previous
                  </button>
                  <button
                    className="btn-secondary"
                    disabled={page >= data.total_pages}
                    onClick={() => go(page + 1)}
                  >
                    Next
                  </button>
                </div>
              </>
            )
          }
        </Load>
      </Panel>
    </>
  );
}
export default function Finance() {
  const [tab, set] = useState("Balances");
  const [id, choose] = useState("");
  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Finance</h1>
      <Tabs tabs={tabs} active={tab} onChange={set} ariaLabel="Finance tools" />
      <div role="tabpanel" className="space-y-5">
        {tab === "Student account" ? (
          <Account id={id} choose={choose} />
        ) : tab === "Bulk invoices" ? (
          <Billing />
        ) : tab === "M-Pesa" ? (
          <MpesaHistory />
        ) : tab === "Reminders" ? (
          <FeeReminders />
        ) : (
          <Report
            key={tab}
            tab={tab}
            open={(value) => {
              choose(value);
              set("Student account");
            }}
          />
        )}
      </div>
    </div>
  );
}
