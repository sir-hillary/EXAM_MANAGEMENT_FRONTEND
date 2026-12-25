import { useState } from "react";
import { school, cents } from "../../api/school.api";
import { money } from "./financeFormat";
import { Check, Field } from "./Common";
import { useSave } from "./useSchool";
import { ErrorMessage } from "../academic/AcademicCommon";

export default function MpesaPrompt({ invoice }) {
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState(null);
  const save = useSave();
  const max = Math.floor(invoice.balance / 100);
  function send(event) {
    event.preventDefault();
    if (save.isPending) return;
    let body = request;
    if (!body) {
      const data = new FormData(event.currentTarget);
      const amount = cents(String(Number(data.get("amount"))));
      const phone = data.get("phone").trim();
      if (!window.confirm("Send a " + money(amount) + " M-Pesa prompt to " + phone + "?")) return;
      body = { phone, amount, request_id: crypto.randomUUID() };
      setRequest(body);
    }
    save.mutate(() => school("finance/invoices/" + invoice.id + "/mpesa", body));
  }
  if (save.data)
    return (
      <p role="status" className="bg-green-50 p-3 break-words">
        Request {save.data.id} · {save.data.status}. Check the M-Pesa tab for reconciliation before recording
        any payment.
      </p>
    );
  if (!open)
    return (
      <button className="btn-secondary" onClick={() => setOpen(true)}>
        Request M-Pesa payment
      </button>
    );
  return (
    <form onSubmit={send} className="space-y-3 rounded-lg bg-slate-50 p-4">
      <p>
        Send a PayBill prompt for up to {money(max * 100)}. The payer enters their PIN only on their own
        phone.
      </p>
      <fieldset disabled={!!request} className="space-y-3">
        <Field
          label="Payer mobile number"
          name="phone"
          type="tel"
          pattern="(0|[+]?254)[17][0-9]{8}"
          placeholder="0712345678"
          autoComplete="off"
        />
        <Field label="Whole KES" name="amount" type="number" min="1" step="1" max={max} defaultValue={max} />
        <Check required label="The payer agreed to receive this prompt." />
      </fieldset>
      <ErrorMessage error={save.error} />
      {save.isError && (
        <p className="break-words">
          Check M-Pesa history for {request.request_id} before retrying. Retry uses the same request ID.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={save.isPending}>
          {save.isPending ? "Sending…" : request ? "Retry same request" : "Send prompt"}
        </button>
        <button
          className="btn-secondary"
          type="button"
          disabled={save.isPending}
          onClick={() => {
            save.reset();
            setRequest(null);
            setOpen(false);
          }}
        >
          Dismiss
        </button>
      </div>
    </form>
  );
}
