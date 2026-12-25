import ReportTable from "./ReportTable.jsx";
import { useState } from "react";
import { school } from "../../api/school.api";
import { Check, Field, Load, Panel, SaveForm } from "./Common";
import { useSchool } from "./useSchool";
import { money, dateTime } from "./financeFormat";

function RequestDetails({ id, back }) {
  const path = "finance/mpesa/" + id;
  const q = useSchool(path);
  const [action, set] = useState("");
  return (
    <Panel
      title="M-Pesa request"
      action={
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={back}>
            Back to history
          </button>
          <button className="btn-secondary" disabled={q.isFetching} onClick={() => q.refetch()}>
            Refresh status
          </button>
        </div>
      }
    >
      <Load query={q}>
        {(r) => {
          const final = ["POSTED", "CLOSED"].includes(r.status);
          const ready = r.dispatch_confirmed && r.receipt && r.callback_code === 0;
          return (
            <>
              <p className="font-semibold text-lg">
                {money(r.amount)} · {r.status}
              </p>
              <dl className="grid sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg">
                {Object.entries({
                  Request: r.id,
                  Invoice: r.invoice_id,
                  "PayBill reference": "F" + r.id.replaceAll("-", "").slice(0, 11),
                  Merchant: r.merchant,
                  "Requested (Nairobi)": dateTime(r.created_at),
                  Checkout: r.checkout_id,
                  "Merchant request": r.merchant_request_id,
                  "Callback code": r.callback_code,
                  Receipt: r.receipt,
                  "Ledger payment": r.payment_id,
                  "Closure reason": r.close_reason,
                }).map(([label, v]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="break-all">{v ?? "—"}</dd>
                  </div>
                ))}
              </dl>
              {!final && (
                <>
                  {!ready && (
                    <p>
                      Awaiting confirmed dispatch and a successful receipt callback. Check the merchant
                      statement before taking further action.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {ready && (
                      <button className="btn-primary" onClick={() => set("post")}>
                        Reconcile payment
                      </button>
                    )}
                    <button className="btn-secondary" onClick={() => set("close")}>
                      Close request
                    </button>
                    {action && (
                      <button className="btn-secondary" onClick={() => set("")}>
                        Cancel
                      </button>
                    )}
                  </div>
                  {ready && action === "post" && (
                    <SaveForm
                      key="post"
                      label="Verify and post payment"
                      confirm={"Verify with Daraja and post " + money(r.amount) + " to this invoice?"}
                      after={() => set("")}
                      submit={(v) => {
                        const receipt_reference = v.receipt_reference.trim().toUpperCase();
                        if (receipt_reference !== r.receipt)
                          throw Error("Receipt does not match the callback.");
                        return school(path + "/reconcile", {
                          receipt_reference,
                          verified_on_statement: true,
                        });
                      }}
                    >
                      <Field
                        label="Merchant statement receipt"
                        name="receipt_reference"
                        maxLength={10}
                        pattern="[A-Za-z0-9]{10}"
                      />
                      <Check
                        required
                        label="I matched the payer, amount, account reference and receipt on the merchant statement."
                      />
                    </SaveForm>
                  )}
                  {action === "close" && (
                    <SaveForm
                      key="close"
                      label="Confirm closure"
                      confirm="Stop processing this request without posting a payment?"
                      after={() => set("")}
                      submit={(v) =>
                        school(path + "/close", { reason: v.reason.trim(), checked_with_provider: true })
                      }
                    >
                      <p>
                        Wait at least two minutes after dispatch. Closing stops processing. It does not cancel
                        a prompt or refund money. Resolve any funds collected first.
                      </p>
                      <Field name="reason" label="Closure reason" maxLength={500} />
                      <Check
                        required
                        label="I checked with the provider and resolved any payment received."
                      />
                    </SaveForm>
                  )}
                </>
              )}
            </>
          );
        }}
      </Load>
    </Panel>
  );
}
export default function MpesaHistory() {
  const [page, go] = useState(1);
  const [id, select] = useState("");
  const q = useSchool("finance/mpesa?page=" + page + "&limit=25", null, !id);
  if (id) return <RequestDetails id={id} back={() => select("")} />;
  return (
    <Panel
      title="M-Pesa requests"
      action={
        <button className="btn-secondary" disabled={q.isFetching} onClick={() => q.refetch()}>
          Refresh history
        </button>
      }
    >
      <p>
        Start a prompt from an outstanding invoice under Student account. Review each request here before
        crediting the ledger.
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          select(new FormData(e.currentTarget).get("key").trim());
        }}
      >
        <Field label="Request ID" name="key" pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}" />
        <button className="btn-secondary">Find request</button>
      </form>
      <Load query={q}>
        {(data) => (
          <>
            <ReportTable
              rows={data.items}
              columns={{
                "Requested (Nairobi)": (r) => dateTime(r.created_at),
                Amount: (r) => money(r.amount),
                Status: (r) => r.status,
                Receipt: (r) => r.receipt,
                Request: (r) => (
                  <button className="text-blue-700 underline" onClick={() => select(r.id)}>
                    {r.id}
                  </button>
                ),
                Invoice: (r) => r.invoice_id,
              }}
            />
            <div className="flex items-center justify-end gap-2">
              <span>
                {data.total} requests · Page {page}
              </span>
              <button className="btn-secondary" disabled={page <= 1} onClick={() => go(page - 1)}>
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
        )}
      </Load>
    </Panel>
  );
}
