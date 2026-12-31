import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, CheckCircle2 } from "lucide-react";
import { downloadSheet, readSheet } from "../../api/studentImports";
import { school } from "../../api/school.api";
import { nairobiDay } from "../dashboard/analytics";
import { Panel, Field, Check } from "./Common";
import { money, dateTime } from "./financeFormat";

const path = "finance/opening-balances";
const issues = {
  INVALID_FIELDS: "Check the source fields",
  LEARNER_NOT_FOUND: "Admission number not found",
  DUPLICATE_LEARNER: "Combine duplicate rows for this learner",
  OPENING_HISTORY_EXISTS: "Opening history exists. Review the original batch.",
};
function minor(value) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function Rows({ report }) {
  const [filter, setFilter] = useState(report.invalid_count ? "Issues" : "All");
  const [search, setSearch] = useState("");
  const matches = report.rows.filter(
    (r) =>
      (filter === "All" ||
        (filter === "Issues"
          ? r.error
          : filter === "Inactive"
            ? r.is_active === false
            : r.school_invoice_count > 0)) &&
      [r.row, r.admission_number, r.learner_name, r.source_reference]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <Panel
      title="Learner matches"
      action={
        <span>
          {matches.length} of {report.rows.length} rows
        </span>
      }
    >
      <div className="flex flex-wrap gap-2">
        {["All", "Issues", "Inactive", "Live invoices"].map((label) => (
          <button
            key={label}
            className="rounded-xl px-3 py-2 font-semibold bg-slate-100 aria-pressed:bg-teal-800 aria-pressed:text-white"
            aria-pressed={filter === label}
            onClick={() => setFilter(label)}
          >
            {label}
          </button>
        ))}
      </div>
      <Field
        optional
        label="Find a row, learner or reference"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div
        className="max-h-[54vh] overflow-auto divide-y divide-slate-200"
        tabIndex={0}
        aria-label="Preview rows"
      >
        {!matches.length && <p>No matching rows.</p>}
        {matches.map((r) => (
          <article key={r.row} className="grid gap-2 py-4 break-words sm:grid-cols-3">
            <div>
              <strong>
                Row {r.row} {r.learner_name && "· " + r.learner_name}
              </strong>
              <p>
                {r.admission_number}{" "}
                {r.is_active === false && <span className="finance-status">Inactive</span>}
              </p>
            </div>
            {r.balance_type && (
              <>
                <div>
                  <strong>
                    {r.balance_type} · {money(r.amount)}
                  </strong>
                  <p>
                    {r.source_period} · {r.source_reference}
                  </p>
                </div>
                <div>
                  {r.school_invoice_count} school invoices<p>Outstanding {money(r.school_outstanding)}</p>
                </div>
              </>
            )}
            {r.error && (
              <p className="sm:col-span-3 rounded-lg bg-red-50 text-red-800 p-2">
                {issues[r.error] || "Review this row"} {r.invalid_fields?.join(", ")}
              </p>
            )}
          </article>
        ))}
      </div>
    </Panel>
  );
}

function Controls({ report, busy, post }) {
  const [values, set] = useState(["", "", ""]);
  const [checked, check] = useState(false);
  const [confirm, approve] = useState(false);
  const [count, debit, credit] = values;
  const expected = {
    row_count: /^\d{1,3}$/.test(count) ? Number(count) : null,
    total_debits: minor(debit),
    total_credits: minor(credit),
  };
  const fields = Object.keys(expected);
  const matched = fields.every((k) => expected[k] === report.totals[k]);
  return (
    <Panel title="3 · Reconcile and post">
      <p>
        Enter the totals independently from the original register. Include zero rows in the count. Enter 0 for
        any absent amount.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {["Register rows", "Register debits (KES)", "Register credits (KES)"].map((label, i) => (
          <div key={label}>
            <Field
              label={label}
              inputMode={i ? "decimal" : "numeric"}
              disabled={busy}
              value={values[i]}
              onChange={(e) => {
                set(values.map((v, n) => (n === i ? e.target.value : v)));
                check(false);
                approve(false);
              }}
            />
            {values[i] &&
              (expected[fields[i]] === report.totals[fields[i]] ? (
                <span className="text-teal-700">Matches</span>
              ) : (
                <span className="text-red-700">Check against the preview</span>
              ))}
          </div>
        ))}
      </div>
      <Check
        disabled={busy || !matched}
        checked={checked}
        onChange={(e) => {
          check(e.target.checked);
          approve(false);
        }}
        label="I verified the learners and excluded charges already on live invoices."
      />
      <Check
        disabled={busy || !checked}
        checked={confirm}
        onChange={(e) => approve(e.target.checked)}
        label="I authorize posting these opening balances to the school ledger."
      />
      <button
        className="btn-primary w-full sm:w-auto"
        disabled={busy || !matched || !checked || !confirm}
        onClick={() => post(expected)}
      >
        {busy ? "Posting…" : "Post opening balances"}
      </button>
    </Panel>
  );
}

function Totals({ totals }) {
  return (
    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 rounded-2xl bg-slate-900 p-4 text-white tabular-nums">
      {Object.entries({
        Rows: totals.row_count,
        Debits: money(totals.total_debits),
        Credits: money(totals.total_credits),
        "Net debit": money(BigInt(totals.total_debits) - BigInt(totals.total_credits)),
      }).map(([name, value]) => (
        <div key={name}>
          <p className="text-teal-200">{name}</p>
          <strong className="break-words">{value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function OpeningImport() {
  const cache = useQueryClient();
  const lock = useRef(false);
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const [review, show] = useState(null);
  const [saved, finish] = useState(null);
  const [reference, setReference] = useState("");
  const [lookup, found] = useState(null);
  const report = review?.report;
  async function run(label, task) {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    fail("");
    found(null);
    try {
      await task();
    } catch (e) {
      if (label === "Posting") {
        show(null);
        fail(
          e.status === 409
            ? "The batch reference or ledger changed. Check the reference and preview again."
            : !e.status || e.status >= 500
              ? "Posting could not be confirmed. Check the batch reference before trying again."
              : e.message,
        );
      } else fail(e.message || "Unable to complete this request.");
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  function preview(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = e.currentTarget.elements.namedItem("file").files[0];
    run("Checking file", async () => {
      show(null);
      const payload = {
        reference: reference.trim(),
        currency: "KES",
        source_description: form.get("description").trim(),
        cutover_date: form.get("date"),
        ...(await readSheet(file)),
      };
      const result = await school(path + "/preview", payload);
      if (!result?.rows?.length || !result.totals) throw Error("No preview returned. Check the file.");
      show({ payload, report: result });
    });
  }
  function post(expected_totals) {
    run("Posting", async () => {
      const result = await school(path + "/commit", {
        ...review.payload,
        expected_totals,
        preview_hash: report.preview_hash,
        reconciled: true,
        confirm: true,
      });
      if (!result?.batch_id || !result.totals) throw Error();
      show(null);
      finish(result);
      for (const key of [
        "school",
        "finance",
        "dashboard",
        "assessment-paper",
        "assigned-papers",
        "examinations",
        "division-papers",
      ])
        void cache.invalidateQueries({ queryKey: [key] });
    });
  }
  if (saved)
    return (
      <Panel title="Opening balances posted">
        <p role="status" className="flex items-center gap-2 font-semibold text-teal-800 break-all">
          <CheckCircle2 />
          {saved.reference} · {saved.cutover_date}
        </p>
        <Totals totals={saved.totals} />
        <p className="break-all">Batch ID {saved.batch_id}</p>
        <button
          className="btn-secondary"
          onClick={() => {
            finish(null);
            setReference("");
          }}
        >
          Import another file
        </button>
      </Panel>
    );
  return (
    <>
      {!review ? (
        <Panel title="1 · Import opening balances">
          <p>Bring forward one school fee balance per learner. This creates no invoices or cash receipts.</p>
          <div className="flex flex-wrap gap-2">
            {["csv", "xlsx"].map((format) => (
              <button
                key={format}
                className="btn-secondary inline-flex items-center gap-2"
                disabled={!!busy}
                onClick={() => run("Downloading", () => downloadSheet(path, "opening-balances", format))}
              >
                <Download size={16} />
                {format === "csv" ? "CSV" : "Excel"} template
              </button>
            ))}
          </div>
          <details>
            <summary className="cursor-pointer font-semibold">How to prepare your register</summary>
            <p>
              Use DEBIT for fees owed, CREDIT for an overpayment or ZERO for a verified zero. Use unsigned KES
              amounts like 1250.50 without commas. Keep admission numbers and references as text to preserve
              leading zeros.
            </p>
            <p>
              Keep the template headers and one sheet. Use plain values without formulas. Exclude all fees
              already invoiced in this system.
            </p>
          </details>
          <form
            onSubmit={preview}
            onChange={() => {
              fail("");
              found(null);
            }}
          >
            <fieldset disabled={!!busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field
                label="Batch reference"
                maxLength={100}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="OPEN-2026-01"
              />
              <Field label="Cutover date" name="date" type="date" max={nairobiDay()} />
              <Field
                label="Source description"
                name="description"
                maxLength={250}
                placeholder="Closing register · Term 3"
              />
              <Field label="Balance file" type="file" name="file" accept=".csv,.xlsx" />
              <p className="sm:col-span-2">CSV or XLSX · Up to 100 learners and 67,500 bytes per file.</p>
              <button className="btn-primary">{busy || "Preview balances"}</button>
              <button
                type="button"
                className="btn-secondary"
                disabled={!reference.trim()}
                onClick={() =>
                  run("Checking reference", async () => {
                    const data = await school(
                      path + "/batches?reference=" + encodeURIComponent(reference.trim()),
                    );
                    found(data.items);
                  })
                }
              >
                Check batch reference
              </button>
            </fieldset>
          </form>
          {lookup && (
            <div role="status" className="break-words">
              {lookup.length
                ? lookup.map((b) => (
                    <div key={b.batch_id}>
                      <p>
                        Already posted · {b.reference} · {dateTime(b.created_at)} · {b.source_description}
                      </p>
                      <Totals totals={b} />
                      <p>Batch ID {b.batch_id}</p>
                    </div>
                  ))
                : "No posted batch found for this reference."}
            </div>
          )}
        </Panel>
      ) : (
        <>
          <Panel
            title="2 · Review opening balances"
            action={
              <button className="btn-secondary" disabled={!!busy} onClick={() => show(null)}>
                Change file or details
              </button>
            }
          >
            <p className="break-words">
              {report.reference} · {report.cutover_date} · {review.payload.source_description}
            </p>
            <Totals totals={report.totals} />
            {report.valid === true && report.invalid_count === 0 ? (
              <p role="status">
                Review every match, including inactive learners. Compare live invoices before posting.
              </p>
            ) : (
              <p role="alert" className="text-red-800">
                {report.invalid_count} rows need attention. Totals exclude these rows. Correct the file and
                preview again.
              </p>
            )}
          </Panel>
          <Rows report={report} />
          {report.valid === true &&
            !report.invalid_count &&
            report.preview_hash &&
            report.rows.length === report.totals.row_count &&
            report.rows.every((r) => !r.error) && <Controls report={report} busy={!!busy} post={post} />}
        </>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
          {error}
        </p>
      )}
    </>
  );
}
