import { Link } from "react-router-dom";
import { Enrollment } from "./Enrollment";
import { ApplicationProgress, ApplicationNext } from "./ApplicationProgress";
import { StudentAvatar } from "../../components/ui/StudentAvatar";
import { useState } from "react";
import { Dialog } from "./Common";
import StatusBadge from "../../components/ui/StatusBadge";
import { school, kes, cents } from "../../api/school.api";
import { Panel, SaveForm, Picker, Field, PlanPicker, Check, List, Load } from "./Common";
import { useSchool } from "./useSchool";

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
function Application({ plans, close }) {
  const [plan, setPlan] = useState("");
  const selected = plans.find((p) => p.id === plan);
  return (
    <Dialog title="New application" onClose={close}>
      <SaveForm
        label="Submit application"
        after={close}
        submit={(v) => {
          return school("guardian/applications", v);
        }}
      >
        <h3 className="font-semibold text-navy-900">Guardian relationship</h3>

        <Field label="Relationship to student" name="relationship_type" maxLength={100} />
        <div className="grid gap-3 sm:grid-cols-2">
          <h3 className="font-semibold text-navy-900 sm:col-span-2">Applicant details</h3>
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
        <h3 className="font-semibold text-navy-900">Grade and fees</h3>
        <PlanPicker plans={plans} value={plan} onChange={(e) => setPlan(e.target.value)} />
        <Field name="residence" label="Residence" options={["DAY", "BOARDING"]} />
        {selected && (
          <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-950">
            Day {kes(selected.day_fee)} · Boarding {kes(selected.boarding_fee)}. The plan deposit is{" "}
            {kes(selected.initial_fee)} if required by school policy.
          </p>
        )}
      </SaveForm>
    </Dialog>
  );
}
function Review({ id, plans, close, policy }) {
  const path = "admissions/" + id,
    query = useSchool(path);

  const [enrolled, setEnrolled] = useState(null);
  const current = query.data;
  const plan = plans.find((p) => p.id === current?.plan_id);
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
              <div className="space-y-4 rounded-2xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <StudentAvatar student={a} />
                  <h3 className="min-w-28 flex-1 text-lg font-semibold text-navy-900">
                    {a.first_name} {a.last_name}
                  </h3>
                  <StatusBadge status={a.learner_id ? "ENROLLED" : a.stage} />
                </div>
                <ApplicationProgress application={a} />
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  {Object.entries({
                    Grade: plan?.grade,
                    Term: plan?.term,
                    Residence: a.residence,
                    "Birth date": a.date_of_birth?.slice(0, 10),
                    "Entry mark": a.entry_mark,
                  }).map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="font-medium">{value ?? "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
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
              ) : !plan ? (
                <p role="status">Enrollment plan unavailable. Check the fee plans before continuing.</p>
              ) : (
                <Enrollment key={a.id} plans={plans} application={a} policy={policy} done={setEnrolled} />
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
export function Admissions({ plans, parent = false, officer = false }) {
  const options = useSchool("admissions/options", null, !parent);
  const policy = options.data;
  const [registered, setRegistered] = useState(null);
  const [open, setOpen] = useState(""),
    mine = useSchool("guardian/applications", null, parent);
  const rows = (items) => (
    <ul className="grid gap-3 lg:grid-cols-2">
      {items.map((a) => {
        const plan = plans.find((x) => x.id === a.plan_id);
        return (
          <li key={a.id} className="min-w-0 space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <StudentAvatar student={a} size="sm" />
              <div className="min-w-28 flex-1 break-words">
                <strong className="text-navy-950">
                  {a.first_name} {a.last_name}
                </strong>
                <p className="text-xs text-slate-600">
                  {plan ? [plan.grade, plan.term].join(" · ") : "Plan unavailable"}
                </p>
              </div>
              <StatusBadge status={a.learner_id ? "ENROLLED" : a.stage} />
            </div>
            <ApplicationProgress application={a} compact={!parent} />
            {!parent && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <ApplicationNext application={a} plan={plan} payment={policy?.initial_payment} />
                  {a.paid != null && <p className="text-xs text-slate-500">{kes(a.paid)} paid</p>}
                </div>
                <button className="btn-secondary" onClick={() => setOpen(a.id)}>
                  Review
                </button>
              </div>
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
        <div className="flex flex-wrap gap-2">
          {!parent && !officer && ["DIRECT", "BOTH"].includes(policy?.workflow) && (
            <button className="btn-primary" disabled={!plans.length} onClick={() => setOpen("direct")}>
              Register student
            </button>
          )}
          {(parent || ["FORMAL", "BOTH"].includes(policy?.workflow)) && (
            <button className="btn-secondary" disabled={!plans.length} onClick={() => setOpen("new")}>
              New application
            </button>
          )}
        </div>
      }
    >
      {!plans.length && <p>No enrollment plans are available yet.</p>}
      {!parent && (
        <Load query={options}>
          {(p) => (
            <div className="rounded-xl bg-teal-50 p-4 text-teal-950">
              <strong>
                {p.workflow === "FORMAL"
                  ? "Staged admission"
                  : p.workflow === "DIRECT"
                    ? "Direct registration"
                    : "Choose an admission route"}
              </strong>
              <p>
                {!officer &&
                  p.workflow !== "FORMAL" &&
                  "Register a student now with a placement and invoice. "}
                {p.workflow !== "DIRECT"
                  ? "Use New application for assessment and approval."
                  : officer
                    ? "Contact an administrator for registration."
                    : "Existing applications can still be reviewed."}
              </p>
              {!officer && (
                <Link to="/settings" className="inline-flex min-h-11 items-center font-semibold underline">
                  Admission and enrollment settings
                </Link>
              )}
            </div>
          )}
        </Load>
      )}
      {officer ? null : parent ? (
        <Load query={mine} empty="No applications yet. Start a new application to apply for a place.">
          {rows}
        </Load>
      ) : (
        <List path="admissions" filter="stage" values={["APPLIED", "ASSESSED", "OFFERED", "ACCEPTED"]}>
          {rows}
        </List>
      )}
      {open === "new" && parent && <Application plans={plans} close={() => setOpen("")} />}
      {!parent &&
        policy &&
        open &&
        (open === "new" || open === "direct" ? (
          <Dialog
            title={open === "direct" ? "Register student" : "New application"}
            onClose={() => setOpen("")}
          >
            <Enrollment
              plans={plans}
              policy={policy}
              direct={open === "direct"}
              done={(r) => {
                if (open === "direct") setRegistered(r);
                setOpen("");
              }}
            />
          </Dialog>
        ) : (
          <Review policy={policy} plans={plans} id={open} close={() => setOpen("")} />
        ))}
      {registered && (
        <Dialog title="Enrollment confirmed" onClose={() => setRegistered(null)}>
          <p role="status">
            Admission number <strong>{registered.admission_number}</strong>
          </p>
          <p>
            {registered.enrollment.class_name} · {registered.enrollment.starts_on}
          </p>
          {registered.enrollment.invoice && (
            <p>Invoice balance {kes(registered.enrollment.invoice.balance)}</p>
          )}
        </Dialog>
      )}
    </Panel>
  );
}
