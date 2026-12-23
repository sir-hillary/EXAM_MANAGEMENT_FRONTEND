import { useState } from "react";
import { Dialog } from "./Common";
import StatusBadge from "../../components/ui/StatusBadge";
import { school, kes, cents } from "../../api/school.api";
import { Panel, SaveForm, Picker, Field, PlanPicker, Placement, Check, List, Load } from "./Common";
import { useSchool, usePlacement } from "./useSchool";

function Amount({ name, label }) {
  return <Field type="number" step="0.01" min="0.01" name={name} label={label + " (KES)"} />;
}
export function Plans({ plans }) {
  const [year, setYear] = useState(""),
    [division, setDivision] = useState(""),
    [open, setOpen] = useState(false);
  const subjects = useSchool("@subjects", null, open);
  return (
    <Panel
      title="Enrollment plans"
      action={
        <button className="btn-primary" onClick={() => setOpen(true)}>
          New plan
        </button>
      }
    >
      {!plans.length && (
        <p>Set fees and default subjects for each grade and term before accepting applications.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <article key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h3 className="font-semibold">
              {p.grade} · {p.term} · {p.curriculum}
            </h3>
            <p>
              Day {kes(p.day_fee)} · Boarding {kes(p.boarding_fee)}
            </p>
            <p>
              Initial payment {kes(p.initial_fee)} · {p.subject_ids.length} subjects
            </p>
            <small>Plan {p.id.slice(0, 6)}</small>
          </article>
        ))}
      </div>
      {open && (
        <Dialog title="New enrollment plan" onClose={() => setOpen(false)}>
          <SaveForm
            label="Create plan"
            confirm="Rates are fixed once saved. Create this plan?"
            after={() => setOpen(false)}
            submit={(v, data) => {
              const subject_ids = data.getAll("subject_ids");
              if (!subject_ids.length || !v.term_id || !v.grade_level_id)
                throw Error("Choose a term, grade and at least one subject.");
              const day_fee = cents(v.day_fee),
                boarding_fee = cents(v.boarding_fee),
                initial_fee = cents(v.initial_fee);
              if (initial_fee > Math.min(day_fee, boarding_fee))
                throw Error("Initial payment cannot exceed either rate.");
              return school("plans", {
                term_id: v.term_id,
                grade_level_id: v.grade_level_id,
                curriculum: v.curriculum,
                subject_ids,
                day_fee,
                boarding_fee,
                initial_fee,
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Picker
                kind="years"
                label="Academic year"
                filter={(r) => r.status !== "CLOSED"}
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
              {year && (
                <Picker
                  key={year}
                  kind="terms"
                  parent={year}
                  name="term_id"
                  label="Term"
                  filter={(r) => r.status !== "CLOSED"}
                />
              )}
              <Picker
                kind="divisions"
                label="Division"
                value={division}
                onChange={(e) => setDivision(e.target.value)}
              />
              {division && (
                <Picker key={division} kind="grades" parent={division} name="grade_level_id" label="Grade" />
              )}
              <Field label="Curriculum" name="curriculum" options={["CBC", "8-4-4"]} />
              <Amount label="Initial payment" name="initial_fee" />
              <Amount label="Day fee" name="day_fee" />
              <Amount label="Boarding fee" name="boarding_fee" />
            </div>
            <h3 className="font-semibold">Default subjects</h3>
            <Load query={subjects}>
              {(rows) => (
                <div className="grid sm:grid-cols-2">
                  {rows
                    .filter((s) => s.is_active)
                    .map((s) => (
                      <Check key={s.id} label={s.name} value={s.id} name="subject_ids" />
                    ))}
                </div>
              )}
            </Load>
          </SaveForm>
        </Dialog>
      )}
    </Panel>
  );
}
function GuardianPicker() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useSchool("@guardians", { search, page, limit: 20 });
  return (
    <div className="space-y-2">
      <Field
        label="Search guardians by name or email"
        type="search"
        optional
        maxLength={120}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      <Load query={query}>
        {({ data, meta }) => (
          <>
            <Field
              key={search + page}
              label="Guardian"
              name="guardian_id"
              options={data
                .filter((g) => g.is_active)
                .map((g) => ({
                  id: g.id,
                  name: g.first_name + " " + g.last_name + " · " + (g.phone || g.email || g.id.slice(0, 6)),
                }))}
            />
            {!data.length && <p>No matches. An existing guardian profile is required.</p>}
            {meta.total_pages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  className="btn-secondary"
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                {page} of {meta.total_pages}
                <button
                  className="btn-secondary"
                  type="button"
                  disabled={page >= meta.total_pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </Load>
    </div>
  );
}
function Application({ plans, parent, close }) {
  const [plan, setPlan] = useState("");
  const selected = plans.find((p) => p.id === plan);
  return (
    <Dialog title="New application" onClose={close}>
      <SaveForm
        label="Submit application"
        after={close}
        submit={(v) => {
          if (!parent && !v.guardian_id) throw Error("Select an existing guardian.");
          return school(parent ? "guardian/applications" : "admissions", v);
        }}
      >
        {!parent && <GuardianPicker />}
        <Field label="Relationship to student" name="relationship_type" maxLength={100} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First name" name="first_name" maxLength={100} />
          <Field label="Last name" name="last_name" maxLength={100} />
          <Field label="Birth date" type="date" name="date_of_birth" />
          <Field
            label="Gender"
            name="gender"
            options={[
              { id: "F", name: "Female" },
              { id: "M", name: "Male" },
              { id: "UNSPECIFIED", name: "Unspecified" },
            ]}
          />
        </div>
        <PlanPicker plans={plans} value={plan} onChange={(e) => setPlan(e.target.value)} />
        <Field name="residence" label="Residence" options={["DAY", "BOARDING"]} />
        {selected && (
          <p>
            Initial payment {kes(selected.initial_fee)} · Day {kes(selected.day_fee)} · Boarding{" "}
            {kes(selected.boarding_fee)}
          </p>
        )}
      </SaveForm>
    </Dialog>
  );
}
function Review({ id, plans, close }) {
  const path = "admissions/" + id,
    query = useSchool(path);
  const [receipt, setReceipt] = useState(false);
  const [enrolled, setEnrolled] = useState(null);
  const current = query.data;
  const plan = plans.find((p) => p.id === current?.plan_id);
  const choice = usePlacement(
    !current?.learner_id && current?.stage === "ACCEPTED" && current.paid >= plan?.initial_fee ? plan : null,
  );
  if (enrolled)
    return (
      <Dialog title="Enrollment confirmed" onClose={close}>
        <p role="status">
          Admission number <strong>{enrolled.admission_number}</strong>
        </p>
        <p>
          {enrolled.enrollment?.class_name} · {enrolled.enrollment?.starts_on}
        </p>
        {enrolled.enrollment?.invoice && <p>Invoice balance {kes(enrolled.enrollment.invoice.balance)}</p>}
      </Dialog>
    );

  return (
    <Dialog title="Review application" onClose={close}>
      <Load query={query}>
        {(a) => {
          const stage = { APPLIED: "ASSESSED", ASSESSED: "OFFERED", OFFERED: "ACCEPTED" }[a.stage];
          return (
            <div className="space-y-4">
              <h3 className="font-semibold">
                {a.first_name} {a.last_name} · {a.stage}
              </h3>
              <p>
                {plan?.grade} · {plan?.term} · {a.residence} · Born {a.date_of_birth.slice(0, 10)} · Mark{" "}
                {a.entry_mark ?? "—"}
              </p>
              <Guardian id={a.guardian_id} />
              {a.learner_id ? (
                <p>Enrollment complete. Open the student directory for placement and invoice details.</p>
              ) : stage ? (
                <SaveForm
                  key={stage}
                  label={
                    { ASSESSED: "Record assessment", OFFERED: "Make offer", ACCEPTED: "Record acceptance" }[
                      stage
                    ]
                  }
                  confirm={"Move application to " + stage + "?"}
                  submit={(v) =>
                    school(path + "/stage", { stage, ...(v.mark ? { entry_mark: Number(v.mark) } : {}) })
                  }
                >
                  {stage === "ASSESSED" && (
                    <Field
                      label="Entry mark (optional)"
                      type="number"
                      name="mark"
                      min="0"
                      max="100"
                      step=".01"
                      optional
                    />
                  )}
                </SaveForm>
              ) : (
                plan && (
                  <>
                    <p className="bg-slate-50 p-3 rounded-lg">
                      Paid {kes(a.paid)} · Initial payment required {kes(plan.initial_fee)}
                    </p>
                    <button className="btn-secondary" onClick={() => setReceipt(!receipt)}>
                      {receipt ? "Cancel receipt" : "Record payment"}
                    </button>
                    {receipt ? (
                      <SaveForm
                        label="Verify receipt"
                        confirm="Confirm that you independently verified this payment?"
                        after={() => setReceipt(false)}
                        submit={(v) => school(path + "/receipts", { ...v, amount: cents(v.amount) })}
                      >
                        <Field name="receipt_reference" label="Receipt reference" maxLength={100} />
                        <Amount name="amount" label="Amount" />
                      </SaveForm>
                    ) : a.paid >= plan.initial_fee ? (
                      <SaveForm
                        label="Confirm enrollment"
                        disabled={!choice.ready}
                        confirm="Issue a permanent admission number, placement and invoice?"
                        submit={(v) =>
                          school(path + "/confirm", {
                            guardian_verified: true,
                            balance: v.balance || "SIZE",
                            ...(v.class_id ? { class_id: v.class_id } : {}),
                          }).then(setEnrolled)
                        }
                      >
                        <Placement choice={choice} />
                        <Check required label="I verified this guardian’s relationship to the student." />
                      </SaveForm>
                    ) : (
                      <p>Collect the outstanding initial payment before confirming enrollment.</p>
                    )}
                  </>
                )
              )}
            </div>
          );
        }}
      </Load>
    </Dialog>
  );
}
function Guardian({ id }) {
  const q = useSchool("@guardian", id);
  return (
    <Load query={q}>
      {(g) => {
        return (
          <p>Guardian · {g ? [g.first_name, g.last_name, g.phone || g.email].join(" ") : "Unavailable"}</p>
        );
      }}
    </Load>
  );
}
export function Admissions({ plans, parent = false }) {
  const [open, setOpen] = useState(""),
    mine = useSchool("guardian/applications", null, parent);
  const rows = (items) => (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => {
        const p = plans.find((x) => x.id === a.plan_id);
        return (
          <li key={a.id} className="flex items-center flex-wrap gap-3 py-3">
            <div className="flex-1 min-w-40">
              <strong>
                {a.first_name} {a.last_name}
              </strong>
              <p>
                {p?.grade} · {p?.term} {a.paid != null && " · " + kes(a.paid) + " paid"}
              </p>
            </div>
            <StatusBadge status={a.learner_id ? "ENROLLED" : a.stage} />
            {!parent && (
              <button className="btn-secondary" onClick={() => setOpen(a.id)}>
                Review
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <Panel
      title={parent ? "My applications" : "Applications"}
      action={
        <button className="btn-primary" disabled={!plans.length} onClick={() => setOpen("new")}>
          New application
        </button>
      }
    >
      {!plans.length && <p>No enrollment plans are available yet.</p>}
      {parent ? (
        <Load query={mine}>{rows}</Load>
      ) : (
        <List path="admissions" filter="stage" values={["APPLIED", "ASSESSED", "OFFERED", "ACCEPTED"]}>
          {rows}
        </List>
      )}
      {open === "new" ? (
        <Application parent={parent} plans={plans} close={() => setOpen("")} />
      ) : (
        open && <Review plans={plans} id={open} close={() => setOpen("")} />
      )}
    </Panel>
  );
}
