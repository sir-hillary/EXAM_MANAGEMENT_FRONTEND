import OpeningBatches from "./OpeningBatches";
import OpeningImport from "./OpeningImport";
import { useAuth } from "../../context/AuthContext";
import { hasDuty } from "../settings/accessRules";
import Fees from "./Fees";
import { DocumentButton } from "./FinanceCommon";
import "./finance.css";
import FeeBreakdown from "./FeeBreakdown";
import { nairobiDay, shiftDay } from "../dashboard/analytics";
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
  "Opening balances",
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
            <FeeBreakdown totals={t} />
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
function Report({ tab, open, delegated }) {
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
          <button className="font-medium text-blue-700 underline" onClick={() => open(r.learner_id, person(r))}>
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
        {!invoices && (
          <div className="flex flex-wrap gap-2">
            {[1, 7, 30].map((days) => (
              <button
                key={days}
                className="btn-secondary"
                onClick={() => {
                  const to = nairobiDay();
                  change({ from: shiftDay(to, 1 - days), to });
                }}
              >
                {days === 1 ? "Today" : "Last " + days + " days"}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {invoices ? (
            delegated ? null : <TermScope value={filters} change={change} />
          ) : (
            <>
              {field("from", "From (Nairobi)", null, "date")}
              {field("to", "Through (Nairobi)", null, "date")}
            </>
          )}
          {!audit && field("kind", "Category", ["SCHOOL", "EXAM"])}
          {!audit && !invoices && (
            <>
              {field("source", "Source", ["ADMISSION", "PAYMENT", "OPENING"])}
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
  const {role,access,user} = useAuth();
  const delegated = !["admin","SCHOOL_ADMIN"].includes(role) && hasDuty(access,"finance.read");
  const [name,setName] = useState("");
  const admin = ["admin","SCHOOL_ADMIN"].includes(role);
  const [selected, set] = useState("Balances");
  const tab = !admin && selected === "Opening balances" ? "Balances" : selected;
  const [id, choose] = useState("");
  const [tracking, track] = useState(null);
  function navigate(next, context = null) {
    track(context);
    set(next);
    document.getElementById("tab-" + next)?.focus();
  }
  return (
    <div className="finance-workspace min-w-0 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase text-teal-700">School accounts</p>
          <h1 className="text-3xl font-bold text-slate-900">Finance</h1>
        </div>
        {!delegated && tab !== "Student account" && (
          <button className="btn-primary" onClick={() => navigate("Student account")}>
            Open student ledger
          </button>
        )}
      </header>
      <Tabs
        tabs={delegated ? tabs.filter(t=>["Balances","Collections","Receipts"].includes(t.key) || (id && t.key==="Student account")) : tabs.filter(t=>admin || t.key!=="Opening balances")}
        active={tab}
        onChange={(next) => {
          track(null);
          set(next);
        }}
        ariaLabel="Finance tools"
      />
      <div role="tabpanel" className="space-y-5">
        {tab === "Student account" && delegated ? (
          <Panel title={name} action={<DocumentButton id={id} />}>
            <Fees key={id} student={{id}} delegated collect={hasDuty(access,"finance.collect")} />
          </Panel>
        ) : tab === "Student account" ? (
          <Account
            id={id}
            choose={choose}
            onTrack={(invoice, requestId) => navigate("M-Pesa", { invoice, requestId })}
          />
        ) : admin && tab === "Opening balances" ? (
          <div key={user?.id ?? user?.email} className="space-y-5">
            <OpeningImport />
            <OpeningBatches open={(learner) => { choose(learner); navigate("Student account"); }} />
          </div>
        ) : tab === "Bulk invoices" ? (
          <Billing />
        ) : tab === "M-Pesa" ? (
          <>
            {tracking && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <button className="btn-secondary" onClick={() => navigate("Student account")}>
                  Back to student account
                </button>
                <span>
                  Invoice history · {tracking.invoice.examination_title || tracking.invoice.kind} ·{" "}
                  {tracking.invoice.term_name} {tracking.invoice.academic_year}
                </span>
                <button className="text-blue-700 underline" onClick={() => track(null)}>
                  All requests
                </button>
              </div>
            )}
            <MpesaHistory key={tracking?.invoice.id || "all"} tracking={tracking} />
          </>
        ) : tab === "Reminders" ? (
          <FeeReminders />
        ) : (
          <Report
            key={tab}
            tab={tab}
            delegated={delegated}
            open={(value,label) => {
              setName(label);
              choose(value);
              navigate("Student account");
            }}
          />
        )}
      </div>
    </div>
  );
}
