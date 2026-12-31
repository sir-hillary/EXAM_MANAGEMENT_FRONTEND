import { useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import Tabs from "../../components/ui/Tabs";
import Dialog from "../../components/ui/Dialog";
import { Result } from "../payroll/Common";
import { kes } from "../payroll/model";
import { useAccounting } from "./model";
import { Audit, Records, Filtered, EventCard } from "./Records";
import Overview from "./Overview";
import Editor from "./Editor";
import "../hr/hr.css";
import "./accounting.css";

const tabs = [
  ["overview", "Overview"],
  ["vouchers", "Vouchers"],
  ["budgets", "Budgets"],
  ["cash", "Petty cash"],
  ["directory", "Directory"],
  ["events", "Transactions"],
  ["history", "Audit history"],
].map(([key, label]) => ({ key, label }));

function Status({ value }) {
  return (
    <span className="expense-status" data-state={value}>
      {value}
    </span>
  );
}
function Detail({ id, open, close }) {
  const { user } = useAuth();
  const query = useAccounting("vouchers/" + id);
  const [history, setHistory] = useState(false);
  return (
    <Dialog
      title="Voucher details"
      onClose={close}
      headerAction={
        <button className="btn-secondary" onClick={close}>
          Close
        </button>
      }
    >
      <Result query={query}>
        {(v) => (
          <div className="space-y-3 text-sm">
            <Status value={v.status} />
            <h3 className="text-lg font-semibold">
              {v.reference} · {kes(v.amount)}
            </h3>
            <p>
              {v.incurred_on} · {v.department_name} · {v.category_name}
            </p>
            <p>
              {v.supplier_name || "No supplier"} · {v.description}
            </p>
            <p>Submitted by {v.created_by}</p>
            {v.reviewed_by && (
              <p>
                Reviewed by {v.reviewed_by} · {v.decision_reason}
              </p>
            )}
            {v.cancelled_by && (
              <p>
                Cancelled by {v.cancelled_by} · {v.cancellation_reason}
              </p>
            )}
            {v.events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
            <div className="flex flex-wrap gap-2">
              {v.status === "PENDING" &&
                (v.created_by === user.id ? (
                  <p>Another administrator must review your voucher.</p>
                ) : (
                  <>
                    <button className="btn-primary" onClick={() => open("decision", v, "APPROVED")}>
                      Approve
                    </button>
                    <button className="btn-danger" onClick={() => open("decision", v, "REJECTED")}>
                      Reject
                    </button>
                  </>
                ))}
              {v.status === "APPROVED" && (
                <button className="btn-primary" onClick={() => open("payment", v)}>
                  Record payment
                </button>
              )}
              {["APPROVED", "PENDING"].includes(v.status) && (
                <button className="btn-secondary" onClick={() => open("decision", v, "CANCELLED")}>
                  Cancel voucher
                </button>
              )}
              {v.status === "PAID" && (
                <button className="btn-danger" onClick={() => open("reversal", v)}>
                  Reverse payment
                </button>
              )}
            </div>
            <button className="btn-secondary" aria-expanded={history} onClick={() => setHistory(!history)}>
              {history ? "Hide" : "View"} audit history
            </button>
            {history && <Audit id={id} />}
          </div>
        )}
      </Result>
    </Dialog>
  );
}

function Directory({ open }) {
  const [path, set] = useState("categories");
  const title = path === "categories" ? "category" : "supplier";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["categories", "suppliers"].map((k) => (
          <button
            key={k}
            className="btn-secondary capitalize"
            aria-pressed={path === k}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
        <button className="btn-primary sm:ml-auto" onClick={() => open(path)}>
          Add {title}
        </button>
      </div>
      <Records key={path} path={path}>
        {(r) => (
          <article className="settings-box space-y-2" key={r.id}>
            <Status value={r.is_active ? "ACTIVE" : "INACTIVE"} />
            <h2>{r.name}</h2>
            <p>{[r.email, r.phone].filter(Boolean).join(" · ")}</p>
            <button className="btn-secondary" onClick={() => open(path, r)}>
              Edit {title}
            </button>
          </article>
        )}
      </Records>
    </div>
  );
}

function Budgets({ open }) {
  return (
    <Filtered
      path="budgets"
      extra={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>Approved vouchers reserve funds. Payroll is separate.</p>
          <button className="btn-primary" onClick={() => open("budgets")}>
            Add budget
          </button>
        </div>
      }
    >
      {(r) => {
        const spent = (Number(r.spent) / Number(r.amount)) * 100;
        const reserved = (Number(r.reserved) / Number(r.amount)) * 100;
        return (
          <article className="settings-box space-y-3" key={r.id}>
            <h2>{r.department_name}</h2>
            <p>
              {r.starts_on} – {r.ends_on}
            </p>
            <strong className="block">
              {kes(r.available)} available of {kes(r.amount)}
            </strong>
            <div
              role="meter"
              aria-label="Budget committed"
              aria-valuenow={Math.round(spent + reserved)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="flex h-3 overflow-hidden rounded-full bg-slate-100"
            >
              <div className="bg-teal-700" style={{ width: spent + "%" }} />
              <div className="bg-amber-500" style={{ width: reserved + "%" }} />
            </div>
            <p>
              Spent {kes(r.spent)} · Reserved {kes(r.reserved)}
            </p>
            <button className="btn-secondary" onClick={() => open("budgets", r)}>
              Edit budget
            </button>
          </article>
        );
      }}
    </Filtered>
  );
}

function Cash({ open, select }) {
  const query = useAccounting("petty-cash");
  return (
    <div className="space-y-4">
      <Result query={query}>
        {(r) => (
          <article className="settings-box space-y-3">
            <h2>Current balance · {kes(r.balance)}</h2>
            <p>Use an approved voucher to record spending from petty cash.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={() => open("transfer", null, "FUND")}>
                Fund petty cash
              </button>
              <button className="btn-secondary" onClick={() => open("transfer", null, "RETURN")}>
                Return petty cash
              </button>
            </div>
          </article>
        )}
      </Result>
      <Records path="petty-cash/events">
        {(e) => <EventCard event={e} key={e.id} showVoucher={select} />}
      </Records>
    </div>
  );
}

function Workspace() {
  const [view, set] = useState({ tab: "overview" });
  const [id, select] = useState("");
  const [editor, edit] = useState(null);
  const { tab, initial } = view;
  function go(tab, initial) {
    set({ tab, initial });
  }
  function open(action, row, status) {
    edit({ action, row, status });
  }
  return (
    <div className="hr-home accounting mx-auto max-w-7xl space-y-4">
      <header className="settings-banner flex flex-wrap items-center justify-between gap-3">
        <div>
          <p>School finance · KES</p>
          <h1>Expenses & accounting</h1>
        </div>
        <button className="btn-secondary" onClick={() => open("vouchers")}>
          <Plus size={17} />
          New voucher
        </button>
      </header>
      <Tabs tabs={tabs} active={tab} onChange={go} ariaLabel="Accounting navigation" />
      <section role="tabpanel" aria-labelledby={"tab-" + tab}>
        {tab === "overview" && <Overview go={go} />}
        {tab === "vouchers" && (
          <Filtered path="vouchers" initial={initial}>
            {(r) => (
              <button
                key={r.id}
                className="settings-box space-y-2 text-left hover:border-teal-700"
                onClick={() => select(r.id)}
              >
                <Status value={r.status} />
                <strong className="block text-base">
                  {r.reference} · {kes(r.amount)}
                </strong>
                <span className="block">
                  {r.department_name} · {r.category_name} · {r.incurred_on}
                </span>
                <span className="block">{r.description}</span>
                <span className="block font-semibold text-teal-800">View voucher →</span>
              </button>
            )}
          </Filtered>
        )}
        {tab === "budgets" && <Budgets open={open} />}
        {tab === "cash" && <Cash open={open} select={select} />}
        {tab === "directory" && <Directory open={open} />}
        {tab === "events" && (
          <Filtered path="events">{(e) => <EventCard key={e.id} event={e} showVoucher={select} />}</Filtered>
        )}
        {tab === "history" && <Audit />}
      </section>
      {id && <Detail id={id} open={open} close={() => select("")} />}
      {editor && <Editor showVoucher={select} editor={editor} close={() => edit(null)} />}
    </div>
  );
}
export default function Accounting() {
  const { role, user } = useAuth();
  return user?.id && ["admin", "SCHOOL_ADMIN"].includes(role) ? (
    <Workspace key={user.id} />
  ) : (
    <p role="alert">Administrator access required.</p>
  );
}
