import { useState } from "react";
import { academicApi } from "../../api/academic.api";
import { kes } from "../../api/school.api";
import { Field, Load, SaveForm } from "./Common";
import { Enrollment } from "./Enrollment";
import { useSchool } from "./useSchool";

function Transfer({ student, placement }) {
  const [open, setOpen] = useState(false);
  const classes = useSchool("@classes", null, open);
  return (
    <section className="space-y-3">
      <button className="btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Cancel transfer" : "Transfer within grade"}
      </button>
      {open && (
        <Load query={classes}>
          {(rows) => {
            const destinations = rows.filter(
              (c) =>
                c.is_active &&
                c.id !== placement.class_id &&
                c.academic_year_id === placement.academic_year_id &&
                c.grade_level_id === placement.grade_level_id,
            );
            if (!destinations.length)
              return <p>No other active class in this grade and year. A separate stream is optional.</p>;
            return (
              <SaveForm
                label="Confirm class transfer"
                confirm="Close this placement the day before the transfer and move the student to the selected class?"
                after={() => setOpen(false)}
                submit={(v) => {
                  if (v.effective_on <= placement.starts_on)
                    throw Error("Choose a date after the placement start.");
                  return academicApi.transitionPlacement(student.id, { ...v, operation: "TRANSFER" });
                }}
              >
                <p>
                  Moving from <strong>{placement.stream}</strong> keeps the original invoice. Capacity and
                  subject eligibility are checked when you confirm.
                </p>
                <Field label="Destination class" name="destination_class_id" options={destinations} />
                <Field label="Transfer date" type="date" name="effective_on" min={placement.starts_on} />
                <Field label="Transfer reason" name="reason" maxLength={500} />
              </SaveForm>
            );
          }}
        </Load>
      )}
    </section>
  );
}

export default function EnrollmentHistory({ student, plans }) {
  const { enrollments } = student;
  const years = useSchool("@years", null, enrollments.length > 0);
  const open = enrollments.find((e) => !e.ends_on);
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-navy-900">Class history</h3>
        <span>
          {enrollments.length} placement{enrollments.length === 1 ? "" : "s"}
        </span>
      </div>
      {!enrollments.length && <p>No placements recorded.</p>}
      <ol className="space-y-3">
        {enrollments.map((e) => {
          const plan = plans.find((p) => p.term_id === e.term_id && p.grade_level_id === e.grade_level_id);
          const year = years.data?.find((y) => y.id === e.academic_year_id);
          return (
            <li
              key={e.id}
              className={
                "space-y-3 rounded-xl border-l-4 bg-slate-50 p-4 " +
                (e.ends_on ? "border-slate-300" : "border-teal-600")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{e.stream}</strong>
                <span className="text-xs font-medium">
                  {e.starts_on} – {e.ends_on || "Open"}
                </span>
              </div>
              <p>
                {[year?.name, plan?.grade, plan?.term, e.curriculum, e.residence].filter(Boolean).join(" · ")}
              </p>
              {e.allocation_ids?.length > 0 && <p>{e.allocation_ids.length} assigned subjects</p>}
              {e.ending_reason && (
                <p>
                  {e.ending_reason.replaceAll("_", " ")} · {e.ending_reason_detail}
                </p>
              )}
              {e.invoice_id ? (
                <dl className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-4">
                  {Object.entries({
                    "Term invoice": e.amount,
                    "Admission credit": e.admission_credit,
                    Payments: e.payments,
                    Balance: e.balance,
                  }).map(([label, amount]) => (
                    <div key={label}>
                      <dt className="text-xs text-slate-600">{label}</dt>
                      <dd className="font-semibold">{amount == null ? "Unavailable" : kes(amount)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-xs text-slate-600">
                  No invoice attached to this placement. Check Fees for the complete account.
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {student.status === "ACTIVE" &&
        (open ? (
          <Transfer key={open.id} student={student} placement={open} />
        ) : (
          <>
            <h4 className="font-semibold">Enroll existing student</h4>
            <Enrollment student={student} plans={plans} />
          </>
        ))}
    </>
  );
}
