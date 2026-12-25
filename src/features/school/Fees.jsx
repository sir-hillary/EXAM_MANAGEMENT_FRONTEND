import { useState } from "react";
import { cents, kes, school } from "../../api/school.api";
import { Check, Field, Load, Picker, PlanPicker, SaveForm } from "./Common";
import { useSchool } from "./useSchool";

function NewCharge({ student, plans, path, close }) {
  const [kind, setKind] = useState("SCHOOL");
  const [planId, choose] = useState("");
  const [mode, setMode] = useState(student.residence || "");
  const plan = plans.find((p) => p.id === planId);
  return (
    <SaveForm
      label="Issue invoice"
      confirm="Issue this charge to the selected student? Check the term and amount first."
      after={close}
      submit={(v) => {
        if (kind === "SCHOOL") return school(path, { kind, plan_id: planId, residence: mode });
        if (!v.examination_id) throw Error("Choose an active examination.");
        return school(path, { kind, examination_id: v.examination_id, amount: cents(v.amount) });
      }}
    >
      <Field
        label="Fee category"
        options={["SCHOOL", "EXAM"]}
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      />
      {kind === "SCHOOL" ? (
        <>
          <PlanPicker plans={plans} value={planId} onChange={(e) => choose(e.target.value)} />
          <Field
            label="Residence for this term"
            options={["DAY", "BOARDING"]}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          />
          {plan && mode && (
            <p>
              Term charge <strong>{kes(mode === "DAY" ? plan.day_fee : plan.boarding_fee)}</strong>
            </p>
          )}
          <p>Enrollment already includes its first invoice. Use this for a term without a school invoice.</p>
        </>
      ) : (
        <>
          <Picker
            kind="activeExams"
            label="Active examination"
            name="examination_id"
            format={(e) => [e.title, e.starts_on || e.id.slice(0, 8)].join(" · ")}
          />
          <p>The student must be on the examination roster.</p>
          <Field label="Exam fee (KES)" name="amount" type="number" min=".01" step=".01" />
        </>
      )}
    </SaveForm>
  );
}
function Invoice({ item, prompt: Prompt }) {
  const [action, set] = useState("");
  const close = () => set("");
  const base = "fees/" + item.id + "/payments";
  return (
    <article className="rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <h3 className="font-semibold text-base">
            {item.examination_title || "School fees"} · {item.academic_year} · {item.term_name}
          </h3>
          <p className="text-slate-500">
            {item.kind} · {item.residence || "Exam fee"} · {item.created_at.slice(0, 10)}
          </p>
        </div>
        <span className={item.balance ? "text-amber-800 font-semibold" : "text-green-800 font-semibold"}>
          {item.status}
        </span>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-lg p-3">
        {Object.entries({
          Invoice: item.amount,
          "Admission credit": item.admission_credit,
          "Net payments": item.payments,
          ...(item.discounts ? { Discounts: item.discounts } : {}),
          ...(item.scholarships ? { Scholarships: item.scholarships } : {}),
          Outstanding: item.balance,
        }).map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="font-medium">{kes(value)}</dd>
          </div>
        ))}
      </dl>
      {item.balance > 0 && (
        <button className="btn-secondary" onClick={() => set(action === "pay" ? "" : "pay")}>
          {action === "pay" ? "Cancel payment" : "Record payment"}
        </button>
      )}
      {Prompt && item.balance >= 100 && <div hidden={!!action}><Prompt invoice={item} /></div>}
      {action === "pay" && item.balance > 0 && (
        <SaveForm
          label="Save verified payment"
          after={close}
          confirm="Record this verified payment against this invoice?"
          submit={(v) =>
            school(base, {
              amount: cents(v.amount),
              receipt_reference: v.receipt_reference,
              method: v.method,
            })
          }
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <Field
              label="Payment (KES)"
              name="amount"
              type="number"
              step=".01"
              min=".01"
              max={item.balance / 100}
            />
            <Field label="Method" name="method" options={["CASH", "BANK", "MPESA"]} />
            <Field label="Receipt reference" name="receipt_reference" maxLength={100} />
          </div>
          <Check required label="I verified the receipt. This records a payment already received." />
        </SaveForm>
      )}
      {item.receipts.map((r) => (
        <div key={r.id} className="border-t border-slate-100 pt-3 space-y-2">
          <p className="break-words">
            {r.verified_at.slice(0, 10)} · {r.method} · {r.receipt_reference} · {kes(r.amount)}
          </p>
          {r.reversed_at ? (
            <p className="text-red-700">
              Reversed {r.reversed_at.slice(0, 10)} · {r.reversal_reason}
            </p>
          ) : (
            <>
              <button className="btn-secondary" onClick={() => set(action === r.id ? "" : r.id)}>
                {action === r.id ? "Cancel reversal" : "Reverse receipt"}
              </button>
              {action === r.id && (
                <SaveForm
                  label="Confirm reversal"
                  confirm="Restore this amount to the balance? This does not transfer any funds."
                  submit={(v) => school(base + "/" + r.id + "/reverse", v)}
                  after={close}
                >
                  <Field name="reason" label="Reason for reversal" maxLength={500} />
                </SaveForm>
              )}
            </>
          )}
        </div>
      ))}
    </article>
  );
}
export default function Fees({ student, plans, prompt }) {
  const path = "students/" + student.id + "/fees";
  const q = useSchool(path);
  const [open, set] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-3 items-center">
        <h3 className="font-semibold">Student statement</h3>
        {student.status === "ACTIVE" && (
          <button className="btn-primary" onClick={() => set(!open)}>
            {open ? "Cancel invoice" : "New invoice"}
          </button>
        )}
      </div>
      {open && <NewCharge student={student} plans={plans} path={path} close={() => set(false)} />}
      <Load query={q} empty="No invoices issued.">
        {(items) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {["SCHOOL", "EXAM"].map((kind) => (
                <div key={kind} className="bg-blue-50 rounded-lg p-4">
                  <p>{kind === "SCHOOL" ? "School" : "Exam"} fees outstanding</p>
                  <strong className="text-xl">
                    {kes(items.filter((i) => i.kind === kind).reduce((sum, i) => sum + i.balance, 0))}
                  </strong>
                </div>
              ))}
            </div>
            {items.map((i) => (
              <Invoice key={i.id} item={i} prompt={prompt} />
            ))}
          </>
        )}
      </Load>
    </div>
  );
}
