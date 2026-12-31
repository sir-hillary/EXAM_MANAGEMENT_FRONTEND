import EnrollmentHistory from "./EnrollmentHistory";
import StudentFamily from "./StudentFamily";
import { academicApi } from "../../api/academic.api";
import Fees from "./Fees";
import { useState } from "react";
import { school } from "../../api/school.api";
import { Panel, Field, Load, SaveForm, Picker } from "./Common";
import { Clinical, Documents } from "./Privacy";
import { useSchool } from "./useSchool";
import { Dialog } from "./Common";
import StatusBadge from "../../components/ui/StatusBadge";
import Tabs from "../../components/ui/Tabs";
import { StudentAvatar } from "../../components/ui/StudentAvatar";
import { StudentCards } from "./StudentCards";

function Identity({ student: s }) {
  const path = "students/" + s.id;
  return (
    <div className="space-y-5">
      <details className="rounded-2xl border border-slate-200 p-3">
        <summary className="cursor-pointer py-2 font-semibold">Correct name or birth date</summary>
        <SaveForm
          label="Save personal details"
          confirm="Apply these corrections to the permanent student profile?"
          submit={(values) => {
            const changes = Object.fromEntries(
              Object.entries(values)
                .map(([k, v]) => [k, v.trim() || null])
                .filter(([k, v]) => v !== (s[k] ?? null)),
            );
            if (!Object.keys(changes).length) throw Error("Change a name or birth date first.");
            return academicApi.updateLearner(s.id, changes);
          }}
        >
          <p>Admission number {s.admission_number} stays unchanged across classes and academic years.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name" name="first_name" defaultValue={s.first_name} maxLength={100} />
            <Field label="Last name" name="last_name" defaultValue={s.last_name} maxLength={100} />
          </div>
          <Field
            label="Birth date"
            type="date"
            name="date_of_birth"
            defaultValue={s.date_of_birth || ""}
            optional
          />
        </SaveForm>
      </details>
      <SaveForm
        label="Update profile"
        submit={(v) => {
          const body = Object.fromEntries(Object.entries(v).filter(([, value]) => value));
          if (v.entry_mark) body.entry_mark = Number(v.entry_mark);
          for (const key of Object.keys(body)) if (body[key] === s[key]) delete body[key];
          if (!Object.keys(body).length) throw Error("Change a profile value first.");
          return school(path, body, "patch");
        }}
      >
        <h3 className="font-semibold text-navy-900">Student details</h3>
        <p>Residence changes do not recalculate existing invoices.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            optional
            label="Gender"
            name="gender"
            options={["F", "M", "UNSPECIFIED"]}
            defaultValue={s.gender ?? ""}
          />
          <Field
            optional
            name="residence"
            label="Residence"
            options={["DAY", "BOARDING"]}
            defaultValue={s.residence ?? ""}
          />
          <Field
            optional
            name="entry_mark"
            type="number"
            label="Entry mark"
            min="0"
            max="100"
            step=".01"
            defaultValue={s.entry_mark ?? ""}
          />
        </div>
      </SaveForm>
      <SaveForm
        key={[!!s.nemis_upi, !!s.birth_certificate_number, !!s.birth_registration_place].join("-")}
        label="Update identifiers"
        confirm="Save these identifiers? Empty fields will be cleared."
        submit={(v) => {
          if (
            !Object.values(v).some((x) => x.trim()) &&
            !s.nemis_upi &&
            !s.birth_certificate_number &&
            !s.birth_registration_place
          )
            throw Error("Enter an identifier or registration place.");
          return school(
            path,
            Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() || null])),
            "patch",
          );
        }}
      >
        <h3 className="font-semibold text-navy-900">Registration and identity</h3>
        <p>Identifiers require guardian consent. Hidden values may appear blank.</p>
        {Object.entries({
          nemis_upi: "NEMIS / UPI",
          birth_certificate_number: "Birth certificate number",
          birth_registration_place: "Birth registration place",
        }).map(([key, label]) => (
          <Field key={key} name={key} label={label} defaultValue={s[key] ?? ""} maxLength={100} optional />
        ))}
      </SaveForm>
    </div>
  );
}
export function Profile({ id, plans, close, initialTab = "Profile" }) {
  const q = useSchool("students/" + id),
    [tab, set] = useState(initialTab);
  return (
    <Dialog title="Student record" width="xl" onClose={close}>
      <Load query={q}>
        {(s) => (
          <div className="student-profile space-y-4 text-sm">
            <div className="rounded-2xl bg-navy-900 p-4 text-white">
              <div className="flex flex-wrap items-center gap-3">
                <StudentAvatar student={s} size="md" className="ring-2 ring-white/30" />
                <div className="min-w-36 flex-1">
                  <h3 className="text-lg font-semibold text-white">
                    {s.first_name} {s.last_name}
                  </h3>
                  <p className="text-sm text-slate-300">
                    {s.admission_number} · Born {s.date_of_birth || "Unknown"}
                  </p>
                </div>
                <StatusBadge status={s.status} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 sm:grid-cols-4">
                {Object.entries({
                  "Latest class": s.enrollments[0]?.stream || "No placement",
                  Residence: s.residence || "Unspecified",
                  "Verified guardians": s.guardians.length,
                  "Visible documents": s.documents.length,
                }).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-300">{label}</dt>
                    <dd className="mt-1 font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <Tabs
              tabs={["Profile", "Enrollments", "Fees", "Guardians", "Status", "Documents", "Clinical"].map(
                (key) => ({
                  key: "record-" + key,
                  label: key,
                }),
              )}
              active={"record-" + tab}
              onChange={(key) => set(key.slice(7))}
              ariaLabel="Student record"
            />
            <div
              role="tabpanel"
              id={"tabpanel-record-" + tab}
              aria-labelledby={"tab-record-" + tab}
              className="space-y-4"
            >
              {tab === "Profile" && (
                <Identity
                  key={[s.first_name, s.last_name, s.date_of_birth, s.gender, s.residence, s.entry_mark].join(
                    "|",
                  )}
                  student={s}
                />
              )}
              {tab === "Enrollments" && <EnrollmentHistory student={s} plans={plans} />}
              {tab === "Fees" && <Fees student={s} plans={plans} />}
              {tab === "Guardians" && <StudentFamily student={s} />}
              {tab === "Status" && (
                <>
                  <h3 className="font-semibold">Status history</h3>
                  {!["ACTIVE", "SUSPENDED"].includes(s.status) && (
                    <p className="rounded-xl bg-slate-50 p-3">
                      This record is retained for historical reporting. Status changes are unavailable.
                    </p>
                  )}
                  {!s.status_history.length && <p>No recorded changes.</p>}
                  {s.status_history.map((h, i) => (
                    <article key={i} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={h.status} />
                        <time>{h.effective_on}</time>
                      </div>
                      <p className="mt-2">{h.reason}</p>
                    </article>
                  ))}
                  {["ACTIVE", "SUSPENDED"].includes(s.status) && (
                    <SaveForm
                      key={s.status}
                      label="Change status"
                      confirm="Apply this status? Transfers, graduation and dropout archive the student."
                      submit={(v) => school("students/" + id + "/status", v)}
                    >
                      <p>
                        Transferred means leaving the school. For a move between classes, use Enrollments.
                        Suspension retains the placement.
                      </p>
                      <Field
                        label="New status"
                        name="status"
                        options={[
                          s.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                          "TRANSFERRED",
                          "GRADUATED",
                          "DROPPED_OUT",
                        ]}
                      />
                      <Field name="effective_on" type="date" label="Effective date" />
                      <Field name="reason" label="Reason" maxLength={500} />
                    </SaveForm>
                  )}
                </>
              )}
              {tab === "Documents" && <Documents id={id} docs={s.documents} />}
              {tab === "Clinical" && <Clinical id={id} />}
            </div>
          </div>
        )}
      </Load>
    </Dialog>
  );
}
export function Directory({ plans, onAdmit }) {
  const [id, set] = useState("");
  return (
    <Panel
      title="Student directory"
      action={
        onAdmit && (
          <button className="btn-primary" onClick={onAdmit}>
            Add student
          </button>
        )
      }
    >
      <StudentCards select={set} />
      {id && <Profile key={id} id={id} plans={plans} close={() => set("")} />}
    </Panel>
  );
}
function TeacherRecord({ id }) {
  const alert = useSchool("students/" + id + "/alert");
  return (
    <>
      <Load query={alert}>
        {(a) => (
          <p className="rounded-lg bg-amber-50 p-3">{a.critical_alert || "No critical alert recorded."}</p>
        )}
      </Load>
      <Clinical id={id} />
    </>
  );
}
export function Teacher() {
  const [classId, choose] = useState(""),
    [id, set] = useState("");
  const roster = useSchool("teacher/classes/" + classId + "/students", null, !!classId);
  return (
    <Panel title="My students">
      <Picker
        kind="teacherClasses"
        label="Class"
        value={classId}
        format={(c) => [c.academic_year_code, c.grade_name, c.name].join(" · ")}
        onChange={(e) => {
          choose(e.target.value);
          set("");
        }}
      />
      {!classId && <p className="rounded-xl bg-slate-50 p-4">Select a class to open its current roster.</p>}
      {classId && (
        <Load query={roster} empty="No current students available.">
          {(rows) =>
            rows.map((r) => (
              <div className="space-y-3 rounded-xl border border-slate-200 p-3" key={r.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StudentAvatar student={r} size="sm" />
                  <strong className="min-w-32 flex-1 break-words">
                    {r.first_name} {r.last_name} · {r.admission_number}
                  </strong>
                  <button
                    aria-expanded={r.id === id}
                    className="btn-secondary"
                    onClick={() => set(r.id === id ? "" : r.id)}
                  >
                    {r.id === id ? "Close" : "View critical alert"}
                  </button>
                </div>
                {r.id === id && <TeacherRecord id={id} />}
              </div>
            ))
          }
        </Load>
      )}
    </Panel>
  );
}
