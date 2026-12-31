import { useState } from "react";
import { Search, UsersRound } from "lucide-react";
import { matchesGuardian } from "../../api/studentImports";
import { kes } from "../../api/school.api";
import { Load } from "./Common";
import { useSchool } from "./useSchool";

const explanations = {
  COLUMN_COUNT: "Keep every template column, including blank ones.",
  UNSAFE_CELL: "Remove formulas and control characters.",
  INVALID_FIELDS: "Check the highlighted fields against the template.",
  FORMAL_PLACEMENT_NOT_ALLOWED: "Leave class and entry mark blank for applications.",
  INVALID_BIRTH_DATE: "Use a birth date before enrollment.",
  RESIDENCE_UNAVAILABLE: "Choose a residence allowed by the school.",
  DUPLICATE_ROW: "Remove the repeated record or review it individually.",
  REVIEW_EXISTING_STUDENT: "Check the existing student or pending application before importing.",
  INCONSISTENT_GUARDIAN: "Use identical guardian names and contacts for siblings.",
  REVIEW_GUARDIAN: "Check conflicting or inactive guardian records manually.",
  EXISTING_GUARDIAN: "This guardian already exists. Remove this row.",
  PAYMENT_REQUIRED: "Use individual registration to record the required payment.",
  NO_ELIGIBLE_CLASS: "Check class availability, capacity and subject offerings.",
};

function Match({ id, family, acknowledge }) {
  const guardian = useSchool("admissions/import/guardians/" + encodeURIComponent(id) + "/verification");
  return (
    <Load query={guardian}>
      {(saved) => {
        if (guardian.isFetching) return <p role="status">Checking saved record…</p>;
        if (!matchesGuardian(saved, family))
          return (
            <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-950">
              The saved details could not be matched. Check the guardian and preview the file again.
            </p>
          );
        return (
          <div className="space-y-3 rounded-xl bg-teal-50 p-3 text-teal-950">
            <div>
              <p className="text-xs font-semibold">Saved guardian record</p>
              <strong>{saved.guardian_name}</strong>
              <p>{[saved.guardian_phone_masked, saved.guardian_email_masked].filter(Boolean).join(" · ")}</p>
            </div>
            <ul aria-label="Relationships to verify" className="divide-y divide-teal-200">
              {family.map((child) => (
                <li key={child.row} className="py-2">
                  Row {child.row} · {child.student_name} · {child.relationship_type}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn-primary min-h-11 w-full sm:w-auto"
              onClick={() => acknowledge(id, true)}
            >
              {family.length === 1
                ? "I verified this relationship"
                : "I verified all " + family.length + " relationships"}
            </button>
          </div>
        );
      }}
    </Load>
  );
}

function RowCard({ row, expanded, toggle, family, checked, acknowledge }) {
  const contact = [row.guardian_phone_masked, row.guardian_email_masked].filter(Boolean).join(" · ");
  const label = checked
    ? "Guardian reviewed"
    : family
      ? "Verify existing guardian"
      : row.guardian_action === "SHARE"
        ? "Shared guardian"
        : "New guardian";
  return (
    <li
      className={
        "space-y-2 rounded-xl border p-3 text-sm wrap-anywhere " +
        (row.code ? "border-amber-200 bg-amber-50 text-amber-950" : "border-slate-200 bg-white")
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <strong className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">Row {row.row}</strong>
        {row.code ? (
          <span>{explanations[row.code] ?? "Check this row."}</span>
        ) : (
          <>
            <strong className="text-base">{row.student_name || row.guardian_name}</strong>
            <span
              className={
                "rounded-full px-2 py-1 text-xs font-semibold " +
                (family && !checked ? "bg-amber-100 text-amber-950" : "bg-teal-50 text-teal-900")
              }
            >
              {label}
            </span>
          </>
        )}
      </div>
      {row.fields?.length > 0 && <p className="font-medium">{row.fields.join(", ")}</p>}
      {!row.code && (
        <>
          {row.student_name && (
            <p className="font-medium">
              {[row.guardian_name, row.relationship_type].filter(Boolean).join(" · ")}
            </p>
          )}
          {contact && <p className="text-slate-600">{contact}</p>}
          {row.shared_with_row != null && (
            <p className="flex items-center gap-2 text-indigo-800">
              <UsersRound size={16} />
              Same guardian as row {row.shared_with_row}
            </p>
          )}
          {row.class_name && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-teal-900">
              <span>
                {[
                  row.class_name,
                  { AUTOMATIC: "Automatic", MANUAL: "Manual override" }[row.placement_mode],
                  row.starts_on,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {row.invoice_amount != null && <strong>{kes(row.invoice_amount)}</strong>}
            </div>
          )}
          {family && !row.guardian_id && (
            <p role="alert">Missing guardian reference. Preview the file again.</p>
          )}
          {checked ? (
            <button
              type="button"
              className="min-h-11 font-semibold text-teal-800 underline"
              onClick={() => acknowledge(row.guardian_id, false)}
            >
              {family.length > 1
                ? `Undo review for all ${family.length} relationships`
                : `Undo guardian review for row ${row.row}`}
            </button>
          ) : (
            row.guardian_id && (
              <>
                <button
                  type="button"
                  className="min-h-11 font-semibold text-teal-800 underline"
                  aria-expanded={expanded}
                  onClick={toggle}
                >
                  {expanded ? "Hide" : "Review"} guardian for row {row.row}
                </button>
                {expanded && <Match id={row.guardian_id} family={family} acknowledge={acknowledge} />}
              </>
            )
          )}
        </>
      )}
    </li>
  );
}

export default function ImportReview({ report, direct, start, families, reviewed, acknowledge }) {
  const { summary, rows, errors } = report;
  const [filter, setFilter] = useState(errors.length ? "errors" : "all");
  const [search, setSearch] = useState("");
  const [match, setMatch] = useState(null);
  const reviewCount = rows.filter((row) => families.has(row.guardian_id)).length;
  const pending = families.size - reviewed.size;
  const shared = summary.shared_guardian_rows ?? rows.filter((r) => r.shared_with_row != null).length;
  const query = search.trim().toLowerCase();
  const shown = [...errors, ...rows]
    .filter((r) => {
      if (filter === "errors" && !r.code) return false;
      if (filter === "review" && !families.has(r.guardian_id)) return false;
      if (filter === "pending" && (!families.has(r.guardian_id) || reviewed.has(r.guardian_id))) return false;
      if (filter === "shared" && r.shared_with_row == null) return false;
      if (filter.startsWith("class:") && filter !== "class:" + r.class_id) return false;
      return (
        !query ||
        String(r.row) === query ||
        [r.student_name, r.guardian_name, r.class_name].some((name) => name?.toLowerCase().includes(query))
      );
    })
    .sort((a, b) => a.row - b.row);
  function select(next) {
    setFilter(next);
    setSearch("");
    setMatch(null);
  }
  const total =
    summary.invoice_total ??
    (rows.every((r) => Number.isFinite(r.invoice_amount))
      ? rows.reduce((sum, r) => sum + r.invoice_amount, 0)
      : null);
  const style = (key) =>
    "min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold " +
    (filter === key
      ? "border-teal-800 bg-teal-800 text-white"
      : "border-slate-200 bg-white text-slate-700 hover:border-teal-600");
  return (
    <section className="space-y-3" aria-label="Review import">
      <h3 className="font-bold">
        {summary.accepted} of {summary.total} rows accepted
      </h3>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        {[
          [summary.new_guardians, "New guardians"],
          [summary.existing_guardians ?? 0, "Existing guardians"],
          [errors.length, "Rows with errors"],
        ].map(([count, label]) => (
          <div key={label}>
            <strong className="block text-xl text-slate-900">{count}</strong>
            {label}
          </div>
        ))}
      </div>
      {direct && (
        <div className="space-y-2 rounded-xl bg-teal-950 p-3 text-sm text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Start · {rows[0]?.starts_on || start || "Term start"}</span>
            {total != null && <strong>Total invoices · {kes(total)}</strong>}
          </div>
          {!!errors.length && <p className="text-teal-100">Estimates include accepted rows only.</p>}
          {!!summary.placements?.length && (
            <>
              <p className="text-teal-100">Select a class to review its placements.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {summary.placements.map((p) => {
                  const key = "class:" + p.class_id;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => select(filter === key ? "all" : key)}
                      className="rounded-xl border border-teal-700 p-3 text-left wrap-anywhere aria-pressed:bg-teal-100 aria-pressed:text-teal-950"
                    >
                      <strong className="block">{p.class_name}</strong>
                      {p.students} {p.students === 1 ? "student" : "students"} · {kes(p.invoice_total)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
      {reviewCount > 0 && (
        <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">
          <p role="status" className="font-bold">
            {reviewed.size} of {families.size} existing guardians reviewed
          </p>
          <progress
            aria-label="Guardian review progress"
            className="block h-2 w-full accent-teal-700"
            value={reviewed.size}
            max={families.size}
          />
          <p>
            Check every relationship, including siblings hidden by filters. Matching contact details alone do
            not prove a relationship.
          </p>
          {pending > 0 && (
            <button
              type="button"
              aria-pressed={filter === "pending"}
              className={style("pending")}
              onClick={() => select("pending")}
            >
              Pending guardians · {pending}
            </button>
          )}
        </div>
      )}
      <div role="group" aria-label="Filter import rows" className="flex flex-wrap gap-2">
        {[
          ["all", "Show all rows"],
          ["errors", "Show errors only", errors.length],
          ["review", "Existing guardian rows · " + reviewCount, reviewCount],
          ["shared", "Shared rows · " + shared, shared],
        ].map(([key, text, count]) =>
          count === 0 ? null : (
            <button
              type="button"
              key={key}
              className={style(key)}
              aria-pressed={filter === key}
              onClick={() => select(key)}
            >
              {text}
            </button>
          ),
        )}
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          autoComplete="off"
          aria-label="Search preview rows"
          placeholder="Name, class or row number"
          className="min-w-0 flex-1 py-2"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setMatch(null);
          }}
        />
      </label>
      <p role="status" className="text-sm text-slate-600">
        Showing {shown.length} of {summary.total} rows
      </p>
      {shown.length ? (
        <ul
          key={filter + ":" + query}
          className="max-h-[48dvh] space-y-2 overflow-y-auto pr-1"
          aria-label="Import rows"
        >
          {shown.map((row) => (
            <RowCard
              key={row.row}
              row={row}
              family={families.get(row.guardian_id)}
              checked={reviewed.has(row.guardian_id)}
              acknowledge={(id, checked) => {
                setMatch(null);
                if (filter === "pending" && pending === 1 && checked) select("all");
                acknowledge(id, checked);
              }}
              expanded={match === row.row}
              toggle={() => setMatch(match === row.row ? null : row.row)}
            />
          ))}
        </ul>
      ) : (
        <button type="button" className="btn-secondary" onClick={() => select("all")}>
          No matches · Clear filters
        </button>
      )}
    </section>
  );
}
