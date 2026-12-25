import ReportTable from "./ReportTable.jsx";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { cents, school } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";
import { useSave } from "./useSchool";
import { Field, Panel, Picker } from "./Common";
import { money, person } from "./financeFormat";
import { TermScope } from "./FinanceCommon";

export default function Billing() {
  const [value, set] = useState({ kind: "SCHOOL" });
  const preview = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: () => {
      const { term_id, class_id, kind, examination_id, amount, grade_level_id } = value;
      if (!term_id) throw Error("Choose a term.");
      if (kind === "EXAM" && !examination_id) throw Error("Choose an active exam for this term.");
      if (value.division && !grade_level_id) throw Error("Choose a grade or clear the division.");
      return school("finance/batches/preview", {
        term_id,
        kind,
        ...(class_id && { class_id }),
        ...(grade_level_id && { grade_level_id }),
        ...(kind === "EXAM" && { examination_id, amount: cents(amount) }),
      });
    },
  });
  const save = useSave();
  const busy = preview.isPending || save.isPending;
  const change = (patch) => {
    preview.reset();
    save.reset();
    set({ ...value, ...patch });
  };
  const p = preview.data;
  function commit() {
    if (
      !p?.eligible ||
      busy ||
      !window.confirm(
        "Issue " +
          p.eligible +
          " invoices totaling " +
          money(p.total) +
          "? Skipped students will not be charged.",
      )
    )
      return;
    const { scope, preview_hash } = p;
    preview.reset();
    save.mutate(() => school("finance/batches", { scope, preview_hash }));
  }
  return (
    <Panel title="Bulk invoices">
      <p>
        Choose a term and optionally narrow the group. Leave grade and class blank for all eligible students.
        Up to 500 candidates can be previewed at once.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) {
            save.reset();
            preview.mutate();
          }
        }}
      >
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field
            label="Category"
            options={["SCHOOL", "EXAM"]}
            value={value.kind}
            onChange={(e) => change({ kind: e.target.value, examination_id: "", amount: "" })}
          />
          <TermScope required value={value} change={change} />
          <Picker
            optional
            kind="divisions"
            label="Division (optional)"
            value={value.division || ""}
            onChange={(e) => change({ division: e.target.value, grade_level_id: "" })}
          />
          {value.division && (
            <Picker
              kind="grades"
              parent={value.division}
              label="Grade"
              value={value.grade_level_id || ""}
              onChange={(e) => change({ grade_level_id: e.target.value })}
            />
          )}
          {value.kind === "EXAM" ? (
            <>
              {value.term_id && (
                <Picker
                  kind="activeExams"
                  label="Active examination"
                  filter={(e) => e.term_id === value.term_id}
                  format={(e) => e.title}
                  value={value.examination_id || ""}
                  onChange={(e) => change({ examination_id: e.target.value })}
                />
              )}
              <Field
                label="Charge per student (KES)"
                type="number"
                step=".01"
                min=".01"
                value={value.amount || ""}
                onChange={(e) => change({ amount: e.target.value })}
              />
            </>
          ) : (
            <p className="self-end">
              School charges use each student’s grade plan and day or boarding status.
            </p>
          )}
          <button className="btn-secondary self-end" disabled={!value.term_id || busy}>
            {preview.isPending ? "Checking…" : "Preview invoices"}
          </button>
        </fieldset>
      </form>
      <ErrorMessage error={preview.error || save.error} />
      {save.isError && <p>Check the invoice directory before generating a fresh preview.</p>}
      {save.isPending && <p role="status">Issuing invoices…</p>}
      {save.data && (
        <p role="status" className="p-4 rounded-lg bg-green-50 text-green-900">
          Issued {save.data.created} invoices · {money(save.data.total)} · {save.data.skipped} skipped · Batch{" "}
          {save.data.batch_id}
        </p>
      )}
      {p && (
        <>
          <p className="font-semibold">
            {p.eligible} eligible · {p.skipped} skipped · {money(p.total)}
          </p>
          <ReportTable
            rows={p.rows}
            columns={{
              Student: person,
              Class: (r) => r.class_name,
              Residence: (r) => r.residence,
              Charge: (r) => (r.skip ? "—" : money(r.amount)),
              Decision: (r) => (r.skip ? "Skip · " + r.skip.replaceAll("_", " ") : "Issue"),
            }}
          />
          <button className="btn-primary" disabled={!p.eligible || busy} onClick={commit}>
            Issue eligible invoices
          </button>
        </>
      )}
    </Panel>
  );
}
