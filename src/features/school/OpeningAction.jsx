import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Dialog from "../../components/ui/Dialog";
import { school, cents } from "../../api/school.api";
import { Field, Check } from "./Common";
import { money } from "./financeFormat";

const titles = {
  SETTLE: "Settle opening debt",
  ALLOCATE: "Apply opening credit",
  UNDO: "Reverse movement",
  REPLACE: "Replace balance",
  REVERSE: "Reverse balance",
  RESTORE: "Restore balance",
};
const blockers = {
  ACTIVE_MOVEMENTS: "Reverse active receipts and allocations first.",
  REFERENCE_IN_USE: "Choose an unused batch reference.",
  UNCHANGED_POSITION: "The amount and source are unchanged.",
};
const describe = (i) => [i.academic_year, i.term_name, money(i.balance) + " due"].join(" · ");

async function prepare(action, entry, invoice, movement, v) {
  const root = "finance/opening-balances/" + entry.entry_id;
  if (v.reason !== undefined && !v.reason.trim()) throw Error("Enter a reason for this change.");
  if (action === "UNDO") {
    return {
      url: root + "/movements/" + movement.id + "/reverse",
      body: { reason: v.reason },
      summary:
        "Reverse " +
        movement.kind +
        " of " +
        money(movement.amount) +
        " · " +
        (movement.receipt_reference || movement.invoice_id),
    };
  }
  if (action === "SETTLE" || action === "ALLOCATE") {
    const amount = cents(v.amount);
    if (amount > entry.remaining) throw Error("Amount exceeds the remaining opening balance.");
    const common = { request_id: crypto.randomUUID(), amount, expected_remaining: entry.remaining };
    if (action === "ALLOCATE") {
      if (!invoice || amount > invoice.balance) throw Error("Choose a school invoice with enough balance.");
      return {
        url: root + "/allocations",
        body: { ...common, invoice_id: invoice.id, expected_balance: invoice.balance },
        summary:
          "Apply " +
          money(amount) +
          " to " +
          describe(invoice) +
          " · Invoice remaining " +
          money(invoice.balance - amount),
      };
    }
    const receipt_reference = v.receipt.trim().toUpperCase();
    if (!receipt_reference) throw Error("Enter a receipt reference.");
    return {
      url: root + "/settlements",
      body: {
        ...common,
        method: v.method,
        receipt_reference,
        ...(v.method === "MPESA" ? { verified_on_statement: true } : {}),
      },
      summary: "Record " + money(amount) + " · " + v.method + " · " + receipt_reference,
    };
  }
  const proposal = { action, reason: v.reason };
  if (action !== "REVERSE") {
    proposal.reference = v.reference.trim();
    proposal.replacement = {
      balance_type: v.type,
      amount: v.type === "ZERO" ? 0 : cents(v.amount),
      source_period: v.period,
      source_reference: v.source,
    };
  }
  const preview = await school(root + "/corrections/preview", proposal);
  if (preview?.valid !== true || !preview.preview_hash)
    throw Error(
      preview?.blockers?.map((code) => blockers[code] || code).join(" ") ||
        "Preview unavailable. Refresh the ledger.",
    );
  const next = proposal.replacement;
  return {
    url: root + "/corrections/commit",
    body: { ...proposal, preview_hash: preview.preview_hash, confirm: true },
    summary: next
      ? next.balance_type +
        " · " +
        money(next.amount) +
        " · " +
        proposal.reference +
        " · " +
        next.source_period +
        " · " +
        next.source_reference
      : "No active opening balance. This leaves the learner unreconciled.",
    change: preview.signed_change,
  };
}

export default function OpeningAction({
  selection: { action, entry, movement },
  invoices,
  student,
  close,
  notify,
}) {
  const cache = useQueryClient();
  const [review, setReview] = useState(null);
  const [method, setMethod] = useState("BANK");
  const [type, setType] = useState(entry.balance_type);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const choices = invoices.filter((i) => i.kind === "SCHOOL" && i.balance > 0);
  const replace = action === "REPLACE" || action === "RESTORE";
  const payment = action === "SETTLE";
  const allocation = action === "ALLOCATE";
  const correction = replace || action === "REVERSE";
  function refresh() {
    for (const key of [
      "school",
      "finance",
      "accounting",
      "dashboard",
      "assessment-paper",
      "division-papers",
      "assigned-papers",
      "examinations",
    ])
      void cache.invalidateQueries({ queryKey: [key] });
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (!review) {
        setReview(
          await prepare(
            action,
            entry,
            choices.find((i) => i.id === values.invoice),
            movement,
            values,
          ),
        );
        return;
      }
      const saved = await school(review.url, review.body);
      if (!(saved?.id || saved?.movement_id || saved?.entry_id)) throw Error();
      refresh();
      const result =
        saved.remaining != null
          ? " · Opening balance remaining " + money(saved.remaining)
          : saved.replacement?.batch_id
            ? " · Batch " + saved.replacement.batch_id
            : "";
      notify({ text: titles[action] + " · Saved. " + review.summary + result });
      close();
    } catch (e) {
      if (review || e.status === 409) {
        refresh();
        notify({
          error: true,
          text:
            review && (!e.status || e.status >= 500)
              ? "Could not confirm the outcome. Check the refreshed history before trying again. " +
                review.summary
              : (e.message || "Request rejected.") + " Review the current ledger before retrying.",
        });
        close();
      } else setError(e.message || "Unable to prepare this change.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog title={titles[action]} description={student} busy={busy} onClose={close}>
      <form className="space-y-4 text-sm break-words" onSubmit={submit}>
        <div className="rounded-xl bg-slate-100 p-3">
          {entry.cutover_date} · {entry.balance_type} {money(entry.amount)} ·{" "}
          {entry.status === "REVERSED" ? "Previously reversed" : money(entry.remaining) + " remaining"}
        </div>
        <fieldset hidden={!!review} disabled={busy || !!review} className="space-y-3 min-w-0">
          {action === "REVERSE" && (
            <p>
              Reverse only if this opening position should no longer apply. To record a verified zero, use
              Replace balance instead.
            </p>
          )}
          {allocation && (
            <>
              <p>Only unpaid school invoices are eligible. Applying credit records no cash.</p>
              <Field
                name="invoice"
                label="School invoice"
                options={choices.map((i) => ({ id: i.id, name: describe(i) }))}
              />
            </>
          )}
          {payment && (
            <Field
              name="method"
              label="Settlement method"
              options={["BANK", "CASH", "MPESA"]}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            />
          )}
          {replace && (
            <>
              <Field name="reference" label="New batch reference" maxLength={100} />
              <Field
                name="type"
                label="Balance type"
                options={["DEBIT", "CREDIT", "ZERO"]}
                value={type}
                onChange={(e) => setType(e.target.value)}
              />
              <Field name="period" label="Source period" defaultValue={entry.source_period} maxLength={100} />
              <Field
                name="source"
                label="Source reference"
                defaultValue={entry.source_reference}
                maxLength={100}
              />
            </>
          )}
          {(payment || allocation || (replace && type !== "ZERO")) && (
            <Field label="Amount (KES)" name="amount" inputMode="decimal" />
          )}
          {payment && (
            <Field
              label="Receipt reference"
              name="receipt"
              pattern={method === "MPESA" ? "[A-Za-z0-9]{10}" : undefined}
              maxLength={method === "MPESA" ? 10 : 100}
            />
          )}
          {payment && method === "MPESA" && (
            <p>
              Enter the 10-character M-Pesa receipt code. This records a completed payment and sends no STK
              prompt.
            </p>
          )}
          {movement && (
            <p>
              {movement.kind} · {money(movement.amount)} · {movement.receipt_reference || movement.invoice_id}
            </p>
          )}
          {(movement || correction) && <Field name="reason" label="Reason" maxLength={replace ? 250 : 500} />}
        </fieldset>
        {review && (
          <div className="space-y-3 rounded-xl bg-teal-50 p-4">
            <strong>{review.summary}</strong>
            {correction && <p>Change in net debt {money(review.change)}</p>}
            {review.body.reason && <p>Reason · {review.body.reason}</p>}
            <p>This change may affect examination clearance. Reversing a record does not issue a refund.</p>
            {payment && method === "MPESA" && (
              <Check
                required
                label="I verified this learner, receipt and amount against the M-Pesa merchant statement."
              />
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {review && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setReview(null)}>
              Edit details
            </button>
          )}
          <button className="btn-secondary" type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button key={review ? "save" : "review"} className="btn-primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : review
                ? "Confirm change"
                : correction
                  ? "Preview correction"
                  : "Review transaction"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
