import OpeningLedger from "./OpeningLedger";
import FeeBreakdown from "./FeeBreakdown";
import MpesaPrompt from "./MpesaPrompt";
import { useState } from "react";
import { RecordPicker } from "../academic/AcademicCommon";
import { cents, school } from "../../api/school.api";
import { Panel, Field, Load, SaveForm } from "./Common";
import { useSchool } from "./useSchool";
import Fees from "./Fees";
import { money, dateTime } from "./financeFormat";
import { DocumentButton, Receipts } from "./FinanceCommon";

function InvoiceAwards({ invoice: i, awards }) {
  const [action, set] = useState("");
  const base = "finance/invoices/" + i.id + "/awards";
  const close = () => set("");
  return (
    <article className="border-t border-slate-200 pt-4 space-y-3">
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <strong>
          {i.academic_year} · {i.term_name} · {i.examination_title || i.kind} · {money(i.balance)} outstanding
        </strong>
        {i.balance > 0 && (
          <button className="btn-secondary" onClick={() => set(action === "grant" ? "" : "grant")}>
            {action === "grant" ? "Cancel" : "Add award"}
          </button>
        )}
      </div>
      {action === "grant" && i.balance > 0 && (
        <SaveForm
          label="Apply award"
          confirm="Reduce this balance without recording a payment?"
          after={close}
          submit={(v) => school(base, { ...v, amount: cents(v.amount), expected_balance: i.balance })}
        >
          <Field name="kind" label="Award type" options={["DISCOUNT", "SCHOLARSHIP"]} />
          <Field
            name="amount"
            label="Reduction (KES)"
            type="number"
            min=".01"
            step=".01"
            max={i.balance / 100}
          />
          <Field name="reason" label="Award reason" maxLength={500} />
        </SaveForm>
      )}
      {awards.map((a) => (
        <div key={a.id} className="space-y-2 break-words">
          <p>
            {dateTime(a.granted_at)} · {a.kind} · {money(a.amount)} · {a.reason}
          </p>
          {a.reversed_at ? (
            <p className="text-red-700">
              Reversed {dateTime(a.reversed_at)} · {a.reversal_reason}
            </p>
          ) : (
            <>
              <button className="btn-secondary" onClick={() => set(action === a.id ? "" : a.id)}>
                {action === a.id ? "Cancel reversal" : "Reverse award"}
              </button>
              {action === a.id && (
                <SaveForm
                  label="Confirm award reversal"
                  confirm="Restore this balance? This may affect examination clearance."
                  after={close}
                  submit={(v) => school(base + "/" + a.id + "/reverse", v)}
                >
                  <Field name="reason" label="Reversal reason" maxLength={500} />
                </SaveForm>
              )}
            </>
          )}
        </div>
      ))}
    </article>
  );
}
function StudentLedger({ id, onTrack }) {
  const profile = useSchool("students/" + id);
  const plans = useSchool("@plans");
  const statement = useSchool("finance/students/" + id + "/statement");
  return (
    <Load query={profile}>
      {(student) => (
        <>
          <Panel
            title={[student.first_name, student.last_name, student.admission_number].join(" · ")}
            action={<DocumentButton id={id} />}
          >
            <Load query={statement}>
              {(s) => (
                <>
                  {s.totals && <FeeBreakdown totals={s.totals} />}
                  <OpeningLedger id={id} student={student} statement={s} />
                  <p>Download the statement or a receipt and open the HTML file to print or save as PDF.</p>
                  <details>
                    <summary className="cursor-pointer font-semibold">
                      Receipt history ({s.receipts.length})
                    </summary>
                    <Receipts rows={s.receipts} />
                  </details>
                  <details>
                    <summary className="cursor-pointer font-semibold">Discounts and scholarships</summary>
                    <p className="py-3">
                      Awards reduce fees without adding to collections. Reversals may affect clearance.
                    </p>
                    {!s.invoices.length && <p>No invoices issued.</p>}
                    {s.invoices.map((i) => (
                      <InvoiceAwards
                        key={i.id + ":" + i.balance}
                        invoice={i}
                        awards={s.awards.filter((a) => a.invoice_id === i.id)}
                      />
                    ))}
                  </details>
                </>
              )}
            </Load>
          </Panel>
          <Panel title="Invoices and payments">
            <Fees student={student} plans={plans.data || []} prompt={MpesaPrompt} onTrack={onTrack} />
            {plans.error && <p role="alert">Could not load fee plans. {plans.error.message}</p>}
          </Panel>
        </>
      )}
    </Load>
  );
}
export default function Account({ id, choose, onTrack }) {
  return (
    <>
      <Panel title="Find a student">
        <RecordPicker
          kind="learners"
          label="Student by name or admission number"
          value={id}
          onChange={choose}
        />
      </Panel>
      {id && <StudentLedger key={id} id={id} onTrack={onTrack} />}
    </>
  );
}
