import { GuardianChoice } from "./Guardians";
import { useState } from "react";
import { useMutation, useQueries } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { school, kes, cents } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Field, PlanPicker, Check, Load, Balance } from "./Common";
import { useSchool, useSave } from "./useSchool";

function useAlternatives(ids) {
  const { user } = useAuth();
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: ["school", user.id, "admissions/" + id, null],
      queryFn: () => school("admissions/" + id),
      retry: false,
      gcTime: 0,
    })),
  });
  return queries;
}
function Alternatives({ ids, plans, queries }) {
  return (
    <section className="rounded-xl bg-amber-50 p-3 space-y-2">
      <strong>Review other applications before proceeding</strong>
      {queries.map((q, i) => (
        <Load key={ids[i]} query={q}>
          {(a) => {
            const p = plans.find((x) => x.id === a.plan_id);
            return (
              <p>
                {a.first_name} {a.last_name} · {p?.grade} {p?.term} · {a.stage} · {kes(a.paid)} paid ·{" "}
                {a.id.slice(0, 8)}
              </p>
            );
          }}
        </Load>
      ))}
      <Check required label="I reviewed these alternatives and selected the current application." />
    </section>
  );
}

function Destination({ plan, pending }) {
  const [date, setDate] = useState("");
  const options = useSchool("admissions/options?plan_id=" + plan.id + (date ? "&starts_on=" + date : ""));
  return (
    <>
      <Field
        label="Start date (optional, defaults to term start)"
        type="date"
        name="starts_on"
        optional
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <Load query={options}>
        {({ classes }) => {
          const available = classes.filter((c) => c.available === null || c.available > 0);
          if (!available.length) return <p role="alert">No available seats for this date.</p>;
          if (available.length === 1)
            return (
              <p className="rounded-xl bg-teal-50 p-3">
                Class assigned automatically · {available[0].class_name}
              </p>
            );
          return (
            <div key={date} className="space-y-3">
              <Field
                label="Stream override (optional)"
                name="class_id"
                optional
                options={available.map((c) => ({
                  id: c.class_id,
                  name: c.class_name + (c.available === null ? "" : " · " + c.available + " free"),
                }))}
              />
              <Balance />
            </div>
          );
        }}
      </Load>
      <button
        className="btn-primary w-full"
        disabled={pending || !options.data?.has_capacity || options.isError}
      >
        {pending ? "Checking…" : "Preview placement"}
      </button>
    </>
  );
}

function Receipt() {
  return (
    <>
      <Field name="receipt_reference" label="Receipt reference" maxLength={100} />
      <Field name="amount" label="Amount (KES)" type="number" min=".01" step=".01" />
      <Check required label="I independently verified this payment." />
    </>
  );
}

export function Enrollment({ plans, policy, application, student, direct = false, done }) {
  const fresh = !student && !application;
  const [guardian, choose] = useState(null);
  const [planId, setPlan] = useState(application?.plan_id || "");
  const plan = plans.find((p) => p.id === planId);
  const [pay, setPay] = useState(false);
  const [review, setReview] = useState(null);
  const [receipt, setReceipt] = useState(false);
  const save = useSave();
  const path = student
    ? "students/" + student.id + "/enrollments"
    : application
      ? "admissions/" + application.id
      : direct
        ? "admissions/direct"
        : "admissions";
  const formal = fresh && !direct;
  const preview = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (data) => {
      const { amount, receipt_reference, ...body } = Object.fromEntries(
        [...data].filter(([, v]) => v !== ""),
      );
      if (body.entry_mark) body.entry_mark = Number(body.entry_mark);
      if (amount) body.payment = { amount: cents(amount), receipt_reference };
      let matches;
      if (fresh) {
        const { guardian_id, first_name, last_name, date_of_birth, plan_id } = body;
        matches = await school("admissions/duplicate-check", {
          guardian_id,
          first_name,
          last_name,
          date_of_birth,
          plan_id,
        });
        if (matches.linked_learner) throw Error("This learner is already linked. Use the student directory.");
        if (matches.pending_application)
          throw Error("An application already exists for this plan. Review it before continuing.");
      }
      const result = formal ? null : await school(path + "/preview", body);
      if (!formal && !result?.preview_hash) throw Error("Placement preview unavailable. Try again.");
      return { body, result, warning: matches?.possible_match };
    },
    onSuccess: setReview,
  });
  const ids = review?.result?.review_required ? review.result.competing_application_ids : [];
  const alternatives = useAlternatives(ids);
  const blocked = alternatives.some((q) => !q.isSuccess || !q.data);
  if (fresh && !guardian) return <GuardianChoice choose={choose} />;
  const label = student
    ? "Enroll existing student"
    : formal
      ? "Submit application"
      : direct
        ? "Complete registration"
        : "Confirm enrollment";
  const person = student || application || review?.body;
  const result = review?.result;
  const fees = result?.fees;
  const placement = result?.placement;

  const residences = student ? ["DAY", "BOARDING"] : policy.residences;
  const payment = policy?.initial_payment;
  const back = () => {
    setReview(null);
    setReceipt(false);
    preview.reset();
  };
  return (
    <div className="space-y-3">
      <div aria-label="Enrollment steps" className="flex gap-2 text-xs font-semibold text-teal-900">
        {["Details", "Review"].map((step, i) => (
          <span
            key={step}
            aria-current={Boolean(i) === !!review ? "step" : undefined}
            className={
              "flex-1 rounded-lg p-2 text-center " +
              (Boolean(i) === !!review ? "bg-teal-100" : "bg-slate-100")
            }
          >
            {i + 1} · {step}
          </span>
        ))}
      </div>
      {guardian && (
        <div className="flex flex-wrap items-center justify-between rounded-xl bg-slate-50 p-3">
          <span>
            Guardian · {guardian.first_name} {guardian.last_name} · {guardian.phone || guardian.email}
          </span>
          {!review && (
            <button
              className="btn-secondary"
              disabled={preview.isPending}
              onClick={() => {
                choose(null);
                setPlan("");
                setPay(false);
                preview.reset();
              }}
            >
              Change guardian
            </button>
          )}
        </div>
      )}
      <form
        className="enrollment-details"
        hidden={!!review}
        onSubmit={(e) => {
          e.preventDefault();
          if (!preview.isPending && !review) {
            save.reset();
            preview.mutate(new FormData(e.currentTarget));
          }
        }}
      >
        <fieldset disabled={preview.isPending || !!review} className="space-y-3">
          {fresh && (
            <>
              <input type="hidden" name="guardian_id" value={guardian.id} />
              <Field label="Relationship to student" name="relationship_type" maxLength={100} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="First name" name="first_name" maxLength={100} />
                <Field label="Last name" name="last_name" maxLength={100} />
                <Field label="Birth date" type="date" name="date_of_birth" />
                <Field
                  label="Gender"
                  name="gender"
                  options={[{ id: "F", name: "Female" }, { id: "M", name: "Male" }, "UNSPECIFIED"]}
                />
              </div>
              {direct && (
                <Field
                  label="Entry mark (optional)"
                  name="entry_mark"
                  type="number"
                  step=".01"
                  min="0"
                  max="100"
                  optional
                />
              )}
            </>
          )}
          {!application && (
            <>
              <PlanPicker plans={plans} value={planId} onChange={(e) => setPlan(e.target.value)} />
              <Field
                label="Residence"
                name="residence"
                options={residences}
                defaultValue={residences.length === 1 ? residences[0] : student?.residence || ""}
              />
              {student && <Field label="Reason" name="reason" maxLength={500} />}
            </>
          )}
          {plan && (
            <p className="rounded-xl bg-slate-50 p-3">
              Day {kes(plan.day_fee)} · Boarding {kes(plan.boarding_fee)}
              {!student &&
                " · " +
                  (payment === "REQUIRED"
                    ? "Initial payment " + kes(plan.initial_fee)
                    : payment === "NONE"
                      ? "Pay after enrollment"
                      : "Optional deposit")}
            </p>
          )}

          {direct && payment !== "NONE" && (
            <>
              <Check
                checked={pay}
                onChange={(e) => setPay(e.target.checked)}
                label="Include a verified payment"
              />
              {pay && <Receipt />}
            </>
          )}
          {application && <p>Paid {kes(application.paid)} · Review placement to manage receipts.</p>}
          <ErrorMessage error={preview.error} />
          {formal ? (
            <button className="btn-primary w-full" disabled={!plan || preview.isPending}>
              {preview.isPending ? "Checking…" : "Check application"}
            </button>
          ) : (
            plan && <Destination key={plan.id} plan={plan} pending={preview.isPending} />
          )}
        </fieldset>
      </form>
      {review && (
        <>
          <div className="rounded-xl bg-navy-900 p-4 text-white space-y-2">
            <strong>
              {person.first_name} {person.last_name} · {plan?.grade} · {plan?.term}
            </strong>
            {fresh && (
              <p>
                {person.date_of_birth} · {person.gender} · {person.relationship_type} · {person.residence}
              </p>
            )}
            {placement && (
              <>
                <p>
                  {placement.class_name} · {placement.starts_on} · {placement.residence} ·{" "}
                  {placement.allocation_ids.length} subjects
                </p>
                <dl className="grid gap-2 border-t border-white/20 pt-3">
                  {Object.entries({
                    "Term invoice": placement.invoice_amount,
                    "Payment credit": fees.admission_credit,
                    "Invoice balance": fees.balance,
                    "Required before enrollment": fees.outstanding_now,
                  })
                    .filter(([, v]) => v != null)
                    .map(([k, v]) => (
                      <div key={k} className="flex flex-wrap justify-between gap-1">
                        <dt>{k}</dt>
                        <dd>{kes(v)}</dd>
                      </div>
                    ))}
                </dl>
                {review.body.payment && <p>Receipt · {review.body.payment.receipt_reference}</p>}
              </>
            )}
          </div>
          <p>{formal ? "This creates an application only." : "A preview does not reserve a seat."}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" disabled={save.isPending} onClick={back}>
              Edit details
            </button>
            {application && fees.initial_payment !== "NONE" && fees.balance > 0 && (
              <button
                className="btn-secondary"
                disabled={save.isPending}
                onClick={() => setReceipt(!receipt)}
              >
                {receipt ? "Cancel receipt" : "Record payment"}
              </button>
            )}
          </div>
          {!formal && !student && !result.can_confirm && (
            <p role="alert">Clear the outstanding initial payment before enrollment.</p>
          )}
          <form
            key={String(receipt)}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (save.isPending || blocked) return;
              const data = new FormData(e.currentTarget);
              const extra = ids.length ? { reviewed_application_ids: ids } : {};
              save.mutate(
                () => {
                  if (receipt)
                    return school(path + "/receipts", {
                      receipt_reference: data.get("receipt_reference"),
                      amount: cents(data.get("amount")),
                      ...(review.body.starts_on ? { starts_on: review.body.starts_on } : {}),
                      ...extra,
                    });
                  return school(application ? path + "/confirm" : path, {
                    ...review.body,
                    ...extra,
                    ...(!formal ? { preview_hash: result.preview_hash } : {}),
                    ...(direct || application ? { guardian_verified: true } : {}),
                    ...(direct ? { admission_approved: true } : {}),
                  });
                },
                {
                  onSuccess: (r) => {
                    back();
                    if (!receipt) done?.(r);
                  },
                  onError: () => {
                    if (!receipt) back();
                  },
                },
              );
            }}
          >
            <fieldset className="space-y-3" disabled={save.isPending}>
              {review.warning && (
                <Check
                  required
                  label="A similar learner or application exists. I checked that this is a separate registration."
                />
              )}
              {!!ids.length && <Alternatives ids={ids} plans={plans} queries={alternatives} />}
              {receipt ? (
                <Receipt />
              ) : (
                <>
                  {(application || direct) && (
                    <Check required label="I verified this guardian’s relationship to the student." />
                  )}
                  {direct && <Check required label="I approve this admission and invoice." />}
                </>
              )}
              {(receipt || formal || student || result.can_confirm) && (
                <button disabled={blocked} className="btn-primary w-full">
                  {save.isPending ? "Saving…" : receipt ? "Verify receipt" : label}
                </button>
              )}
            </fieldset>
          </form>
        </>
      )}
      <ErrorMessage error={save.error} />
    </div>
  );
}
