import { hasDuty } from "../settings/accessRules";
import { printPayslip } from "./printPayslip";
import toast from "react-hot-toast";
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { useSchoolName } from "../../schoolConfig";
import Tabs from "../../components/ui/Tabs";
import Dialog from "../../components/ui/Dialog";
import { payrollApi } from "../../api/payroll.api";
import { Breakdown, ErrorText, List, Person, Result, Totals, Write } from "./Common";
import { Policy, Salaries } from "./Plans";
import { kes, today, usePayroll } from "./model";
import "../hr/hr.css";
import "./payroll.css";

const tabs = [
  ["overview", "Overview"],
  ["salary", "Salaries"],
  ["process", "Run payroll"],
  ["history", "Payslips"],
  ["settings", "Settings"],
].map(([key, label]) => ({ key, label }));

function Overview({ month, go }) {
  const [from, setFrom] = useState(month);
  const [to, setTo] = useState(month);
  const valid = !!from && !!to && from <= to;
  const report = usePayroll("reports", { from, to }, valid);
  const policy = usePayroll("settings");
  return (
    <div className="space-y-4">
      <Result query={policy}>
        {(p) => (
          <button
            className="settings-box w-full text-left font-semibold text-teal-800"
            onClick={() => go("settings")}
          >
            {p.revision
              ? "Statutory deductions " +
                (p.statutory_enabled ? "on" : "off") +
                " · Welfare " +
                (p.welfare ? "on" : "off") +
                " · Manage settings →"
              : "Review payroll settings before the first run →"}
          </button>
        )}
      </Result>
      <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-3">
        <label>
          From month
          <input
            type="month"
            className="input-field"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Through month
          <input type="month" className="input-field" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="btn-primary col-span-2 sm:col-span-1" onClick={() => go("process")}>
          Run payroll
        </button>
      </div>
      {valid ? (
        <Result query={report}>
          {(r) => (
            <>
              <h2 className="font-semibold">Finalized payroll · {r.totals.payslips} payslips</h2>
              <Totals values={r.totals} />
              <div className="grid gap-3 sm:grid-cols-2">
                <article className="settings-box space-y-2">
                  <h2>Statutory deductions</h2>
                  {r.statutory.length ? (
                    r.statutory.map((v) => (
                      <p key={v.code}>
                        {v.code} · {kes(v.amount)}
                      </p>
                    ))
                  ) : (
                    <p>No deductions recorded.</p>
                  )}
                </article>
                <article className="settings-box space-y-2">
                  <h2>Welfare contributions</h2>
                  {r.welfare.length ? (
                    r.welfare.map((w) => (
                      <p key={w.month}>
                        {w.month} · {w.team.department_name} · {w.team.head_name} · {kes(w.amount)}
                      </p>
                    ))
                  ) : (
                    <p>No contributions recorded.</p>
                  )}
                </article>
              </div>
            </>
          )}
        </Result>
      ) : (
        <p role="alert">Choose a valid month range.</p>
      )}
    </div>
  );
}

function Process({ month, setMonth, complete, previewOnly }) {
  const preview = useMutation({ mutationFn: payrollApi.preview, retry: false, gcTime: 0 });
  const [confirm, setConfirm] = useState(false);
  const data = preview.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Payroll month
          <input
            className="input-field"
            type="month"
            value={month}
            disabled={preview.isPending}
            onChange={(e) => {
              preview.reset();
              setMonth(e.target.value);
            }}
          />
        </label>
        <button
          className="btn-primary"
          disabled={!month || preview.isPending}
          onClick={() => preview.mutate(month)}
        >
          {preview.isPending ? "Checking…" : "Preview payroll"}
        </button>
      </div>
      <ErrorText error={preview.error} />
      {data && (
        <>
          <h2 className="font-semibold">
            {data.valid ? "Ready for review" : "Resolve issues before finalizing"} · {data.slips.length} staff
          </h2>
          {data.issues.map((i) => (
            <p key={i} role="alert">
              {i}
            </p>
          ))}
          <Totals values={data.totals} />
          {data.settings.welfare_team && (
            <p>
              Welfare · {data.settings.welfare_team.department_name} · {data.settings.welfare_team.head_name}
            </p>
          )}
          {data.slips.map((row) => (
            <details className="settings-box" key={row.staff_id} open={!!row.issues.length}>
              <summary className="cursor-pointer font-semibold">
                {row.staff_name} · {row.staff_code} ·{" "}
                {row.issues.length ? "Review required" : kes(row.pay.totals.net)}
              </summary>
              <Breakdown row={row} />
            </details>
          ))}
          {!previewOnly && <button disabled={!data.valid} className="btn-primary w-full" onClick={() => setConfirm(true)}>
            Finalize payroll
          </button>}
          {!previewOnly && confirm && (
            <Write
              title="Confirm monthly payroll"
              close={() => {
                setConfirm(false);
                preview.reset();
              }}
              onSaved={complete}
              submit="Confirm finalization"
              save={(form) =>
                payrollApi.finalize({
                  month: data.month,
                  preview_hash: data.preview_hash,
                  reason: form.get("reason").trim(),
                })
              }
            >
              <strong>
                {data.month} · {data.slips.length} staff · {kes(data.totals.net)} net
              </strong>
              <p>
                This permanently closes this month and any earlier skipped months. Check all staff and
                deductions first. No money is transferred.
              </p>
              <label className="pay-toggle">
                <input required type="checkbox" />I reviewed this payroll and the closing month
              </label>
            </Write>
          )}
        </>
      )}
    </div>
  );
}

function Slip({ id, close }) {
  const slip = usePayroll("payslips/" + id);
  const school = useSchoolName();
  const statement = useRef(null);
  const [pay, setPay] = useState(false);
  return (
    <Dialog
      title="Payslip"
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close
        </button>
      }
    >
      <Result query={slip}>
        {(s) => (
          <>
            <article ref={statement} className="space-y-3 wrap-anywhere">
              <h3 className="font-bold">
                {school} · Payslip · {s.month}
              </h3>
              <Breakdown row={s.snapshot} />
              {s.welfare_team && (
                <p>
                  Welfare · {s.welfare_team.department_name} · {s.welfare_team.head_name}
                </p>
              )}
              <strong>{s.payment_status.replaceAll("_", " ")}</strong>
              {s.reference && (
                <p>
                  {s.paid_on} · {s.reference}
                </p>
              )}
            </article>
            <button
              className="btn-secondary mr-2"
              onClick={() => {
                try {
                  printPayslip(statement.current);
                } catch {
                  toast.error("Unable to open the print dialog");
                }
              }}
            >
              Print payslip
            </button>
            {s.payment_status === "UNPAID" && (
              <button className="btn-primary" onClick={() => setPay(true)}>
                Record payment
              </button>
            )}
            {pay && (
              <Write
                title="Verify salary payment"
                payment
                close={() => setPay(false)}
                submit="Confirm payment record"
                save={(form) =>
                  payrollApi.payment(id, {
                    reference: form.get("reference").trim(),
                    paid_on: form.get("paid_on"),
                  })
                }
              >
                <strong>
                  {s.snapshot.staff_name} · {s.month} · {kes(s.snapshot.pay.totals.net)}
                </strong>
                <p>Record only a verified full payment. This cannot be reversed here and sends no money.</p>
                <label>
                  Payment reference
                  <input name="reference" required maxLength={100} />
                </label>
                <label>
                  Paid on
                  <input name="paid_on" type="date" required max={today()} defaultValue={today()} />
                </label>
                <label className="pay-toggle">
                  <input type="checkbox" required />I verified the full payment
                </label>
              </Write>
            )}
          </>
        )}
      </Result>
    </Dialog>
  );
}

function History({ initial }) {
  const [run, setRun] = useState(initial);
  const [person, setPerson] = useState("");
  const [id, setId] = useState("");
  const detail = usePayroll("runs/" + run, undefined, !!run);
  const path = run ? "runs/" + run + "/payslips" : person ? "staff/" + person + "/payslips" : "runs";
  return (
    <div className="space-y-4">
      {run ? (
        <>
          <button className="btn-secondary" onClick={() => setRun("")}>
            All runs
          </button>
          <Result query={detail}>
            {(r) => (
              <>
                <h2 className="font-semibold">Finalized · {r.month}</h2>
                <Totals values={r.totals} />
              </>
            )}
          </Result>
        </>
      ) : (
        <Person value={person} change={setPerson} />
      )}
      {person && (
        <button className="btn-secondary" onClick={() => setPerson("")}>
          All runs
        </button>
      )}
      <List
        path={path}
        key={path}
        empty={run || person ? "No payslips found." : "No finalized payroll runs."}
      >
        {(r) => (
          <button
            className="settings-box flex w-full flex-wrap justify-between gap-2 text-left hover:border-teal-700"
            key={r.id}
            onClick={() => (r.snapshot ? setId(r.id) : setRun(r.id))}
          >
            <strong>
              {r.month} · {r.snapshot ? r.snapshot.staff_name + " · " + r.snapshot.staff_code : "Payroll"}
            </strong>
            <span>
              {kes((r.snapshot?.pay.totals ?? r.totals).net)} net ·{" "}
              {r.snapshot ? r.payment_status.replaceAll("_", " ") : "View payslips"} →
            </span>
          </button>
        )}
      </List>
      {id && <Slip id={id} close={() => setId("")} />}
    </div>
  );
}

function Workspace() {
  const [tab, setTab] = useState("overview");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [initial, setInitial] = useState("");
  function go(key) {
    setInitial("");
    setTab(key);
  }
  return (
    <div className="hr-home payroll mx-auto max-w-7xl space-y-4">
      <header className="settings-banner">
        <p>Staff & HR</p>
        <h1>Payroll</h1>
        <div className="mt-2 text-sm">School administrator · KES</div>
      </header>
      <Tabs tabs={tabs} active={tab} onChange={go} ariaLabel="Payroll navigation" />
      <section role="tabpanel" aria-labelledby={"tab-" + tab}>
        {tab === "overview" && <Overview month={month} go={go} />}
        {tab === "salary" && <Salaries month={month} />}
        {tab === "process" && (
          <Process
            month={month}
            setMonth={setMonth}
            complete={(r) => {
              setInitial(r.id);
              setTab("history");
            }}
          />
        )}
        {tab === "history" && <History initial={initial} />}
        {tab === "settings" && <Policy />}
      </section>
    </div>
  );
}
export default function Payroll() {
  const { role, user, access } = useAuth();
  const [month,setMonth] = useState(today().slice(0,7));
  if (user?.id && !["admin","SCHOOL_ADMIN"].includes(role) && hasDuty(access,"payroll.prepare"))
    return <section className="space-y-4"><h1 className="text-2xl font-bold">Payroll preview</h1>
      <Process key={user.id} month={month} setMonth={setMonth} previewOnly /></section>;
  return ["admin", "SCHOOL_ADMIN"].includes(role) && user?.id ? (
    <Workspace key={user.id} />
  ) : (
    <p role="alert">Administrator access required.</p>
  );
}
