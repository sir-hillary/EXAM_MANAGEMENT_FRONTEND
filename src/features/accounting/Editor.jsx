import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Dialog from "../../components/ui/Dialog";
import { writeAccounting } from "../../api/accounting.api";
import { decimal, kes } from "../payroll/model";
import { ErrorText } from "../payroll/Common";
import { Picker } from "./Records";
import { nairobiDate, requestFor } from "./model";

const titles = {
  categories: "category",
  suppliers: "supplier",
  budgets: "budget",
  vouchers: "Submit voucher",
  payment: "Record payment",
  reversal: "Reverse payment",
  APPROVED: "Approve voucher",
  REJECTED: "Reject voucher",
  CANCELLED: "Cancel voucher",
  FUND: "Fund petty cash",
  RETURN: "Return petty cash",
};

function Money({ initial }) {
  return (
    <label>
      Amount (KES)
      <input
        name="amount"
        type="text"
        inputMode="decimal"
        maxLength={18}
        required
        defaultValue={decimal(initial)}
        placeholder="0.00"
      />
    </label>
  );
}
function Reference() {
  return (
    <label>
      Reference
      <input name="reference" required maxLength={100} pattern=".*\S.*" autoComplete="off" />
    </label>
  );
}
function Budget({ row }) {
  const [start, setStart] = useState("");
  return row ? (
    <>
      <strong>
        {row.department_name} · {row.starts_on} – {row.ends_on}
      </strong>
      <p>
        Reserved {kes(row.reserved)} · Spent {kes(row.spent)}
      </p>
      <Money initial={row.amount} />
    </>
  ) : (
    <>
      <Picker resource="departments" label="Department" name="department_id" />
      <label>
        Starts on
        <input type="date" name="starts_on" required onChange={(e) => setStart(e.target.value)} />
      </label>
      <label>
        Ends on
        <input type="date" name="ends_on" min={start} required />
      </label>
      <Money />
      <p>The limit covers approved and paid vouchers by incurred date. Payroll is separate.</p>
    </>
  );
}
function Voucher() {
  return (
    <>
      <Reference />
      <label>
        Incurred on
        <input type="date" name="incurred_on" required defaultValue={nairobiDate()} max={nairobiDate()} />
      </label>
      <Picker label="Department" name="department_id" resource="departments" />
      <Picker label="Category" name="category_id" resource="categories" />
      <Picker label="Supplier (optional)" name="supplier_id" resource="suppliers" optional />
      <Money />
      <label>
        Description
        <textarea required name="description" maxLength={500} />
      </label>
      <p>
        Another administrator must review this voucher. Do not enter salaries already recorded in Payroll.
      </p>
    </>
  );
}
function Movement({ action, row, status }) {
  const original = row?.events?.find((e) => e.kind === "PAYMENT");
  return (
    <>
      {row && (
        <>
          <strong>
            {row.reference} · {kes(row.amount)}
          </strong>
          <p>
            {row.description} · {row.department_name}
          </p>
        </>
      )}
      {action === "decision" ? (
        <p>
          {status === "APPROVED"
            ? "Approval reserves the full amount against any applicable department budget."
            : "This decision closes the voucher."}
        </p>
      ) : (
        <>
          {action === "transfer" ? (
            <>
              <Money />
              <p>
                This moves money between school funds and petty cash. It does not change school expenditure.
              </p>
            </>
          ) : (
            <p>This records a verified full {action}. No money is sent or refunded.</p>
          )}
          {action === "reversal" && original && (
            <p>
              Original payment · {original.reference} · {original.method}
            </p>
          )}
          <Reference />
          <label>
            Transaction date
            <input
              name="occurred_on"
              type="date"
              min={original?.occurred_on || row?.incurred_on}
              defaultValue={nairobiDate()}
              max={nairobiDate()}
              required
            />
          </label>
          {action === "payment" && (
            <label>
              Payment method
              <select name="method" required defaultValue="">
                <option value="">Choose method…</option>
                <option value="BANK">Bank</option>
                <option value="CASH">Cash</option>
                <option value="MPESA">M-Pesa</option>
                <option value="PETTY_CASH">Petty cash</option>
              </select>
            </label>
          )}
        </>
      )}
    </>
  );
}
export default function Editor({ editor, close, showVoucher }) {
  const { action, row, status } = editor;
  const directory = action === "categories" || action === "suppliers";
  const title =
    directory || action === "budgets" ? (row ? "Edit " : "Add ") + titles[action] : titles[status || action];
  const confirm = ["decision", "transfer", "payment", "reversal"].includes(action);
  const cache = useQueryClient();
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: writeAccounting,
    retry: false,
    gcTime: 0,
    onSuccess: async (result) => {
      toast.success("Accounting record saved");
      await cache.invalidateQueries({ queryKey: ["accounting"] });
      close();
      if (action === "vouchers") showVoucher(result.id);
    },
  });
  const problem = save.error;
  const blocked = problem && (problem.status === 409 || !problem.status || problem.status >= 500);
  function submit(event) {
    event.preventDefault();
    if (blocked || save.isPending) return;
    const form = new FormData(event.currentTarget);
    if (
      (action === "vouchers" && (!form.get("category_id") || !form.has("supplier_id"))) ||
      ((action === "vouchers" || (action === "budgets" && !row)) && !form.get("department_id"))
    ) {
      setValidation("Wait for the directory lists or retry the failed lookup.");
      return;
    }
    try {
      setValidation("");
      save.mutate(requestFor(editor, form));
    } catch (error) {
      setValidation(error.message);
    }
  }
  return (
    <Dialog
      title={title}
      busy={save.isPending}
      onClose={close}
      headerAction={
        <button disabled={save.isPending} className="btn-secondary" onClick={close}>
          Close
        </button>
      }
    >
      <form onSubmit={submit}>
        <fieldset disabled={save.isPending} className="account-fields">
          {directory && (
            <>
              <label>
                Name
                <input required name="name" maxLength={100} defaultValue={row?.name} />
              </label>
              {action === "suppliers" && (
                <>
                  <label>
                    Phone (optional)
                    <input name="phone" type="tel" maxLength={26} defaultValue={row?.phone ?? ""} />
                  </label>
                  <label>
                    Email (optional)
                    <input type="email" name="email" maxLength={254} defaultValue={row?.email ?? ""} />
                  </label>
                </>
              )}
              {row && (
                <label>
                  Availability
                  <select name="is_active" defaultValue={String(row.is_active)}>
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </label>
              )}
            </>
          )}
          {action === "vouchers" && <Voucher />}
          {action === "budgets" && <Budget row={row} />}
          {confirm && <Movement {...editor} />}
          {!directory && action !== "vouchers" && (
            <label>
              Reason
              <textarea required name="reason" maxLength={500} placeholder="Avoid private banking details." />
            </label>
          )}
          {confirm && (
            <label className="check">
              <input required type="checkbox" />I have verified this {action}
            </label>
          )}
          {validation && <p role="alert">{validation}</p>}
          <ErrorText error={problem} />
          {blocked ? (
            <>
              <p>Check the saved record or transaction reference before retrying.</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  cache.invalidateQueries({ queryKey: ["accounting"] });
                  close();
                }}
              >
                Close and refresh
              </button>
            </>
          ) : (
            <button
              className={
                action === "reversal" || status === "CANCELLED" || status === "REJECTED"
                  ? "btn-danger"
                  : "btn-primary"
              }
            >
              {save.isPending ? "Saving…" : confirm ? titles[status || action] + " ✓" : "Save record"}
            </button>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}
