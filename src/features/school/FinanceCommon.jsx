import ReportTable from "./ReportTable.jsx";
import { useMutation } from "@tanstack/react-query";
import client from "../../api/client";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Field } from "./Common";
import { useSchool } from "./useSchool";

import { money, person, dateTime } from "./financeFormat";
export function Metrics({ values }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Object.entries(values).map(([label, v]) => (
        <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <dt className="text-xs font-medium text-slate-600">{label}</dt>
          <dd className="text-lg mt-1 text-slate-900 font-semibold tabular-nums break-words">{money(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
export function DocumentButton({ reference, id }) {
  const download = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const path = id
        ? "students/" + id + "/statement/print"
        : "receipt/print?reference=" + encodeURIComponent(reference);
      const { data } = await client.get("/school/finance/" + path, { responseType: "blob" });
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(data);
      anchor.download = id ? "statement-" + id + ".html" : "receipt-" + reference + ".html";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
    },
  });
  return (
    <>
      <button className="btn-secondary" disabled={download.isPending} onClick={() => download.mutate()}>
        {id ? "Download statement" : "Download receipt"}
      </button>
      <ErrorMessage error={download.error} />
    </>
  );
}
const receiptColumns = {
  Verified: (r) => dateTime(r.verified_at),
  Reference: (r) => r.receipt_reference,
  Source: (r) => r.source,
  Method: (r) => r.method,
  Amount: (r) => money(r.amount),
  Status: (r) =>
    r.reversed_at ? (
      <span className="text-red-700">
        Reversed {dateTime(r.reversed_at)} · {r.reversal_reason}
      </span>
    ) : (
      "Verified"
    ),
  Document: (r) => <DocumentButton reference={r.receipt_reference} />,
};
export function TermScope({ value, change, required = false }) {
  const year = value.academic_year_id;
  const years = useSchool("@years");
  const terms = useSchool("@terms", year, !!year);
  const classes = useSchool("@classes", null, !!year);
  const error = years.error || terms.error || classes.error;
  return (
    <>
      <Field
        label="Academic year"
        optional={!required}
        options={years.data || []}
        value={year || ""}
        onChange={(e) =>
          change({ academic_year_id: e.target.value, term_id: "", class_id: "", examination_id: "" })
        }
      />
      {year && (
        <>
          <Field
            label="Term"
            optional={!required}
            options={terms.data || []}
            value={value.term_id || ""}
            onChange={(e) => change({ term_id: e.target.value, examination_id: "" })}
          />
          <Field
            label="Class (optional)"
            optional
            options={(classes.data || []).filter((c) => c.academic_year_id === year)}
            value={value.class_id || ""}
            onChange={(e) => change({ class_id: e.target.value })}
          />
        </>
      )}
      <ErrorMessage error={error} />
    </>
  );
}

export function Receipts({ rows, directory = false }) {
  return (
    <ReportTable
      rows={rows}
      columns={directory ? { Student: person, Category: (r) => r.kind, ...receiptColumns } : receiptColumns}
    />
  );
}
