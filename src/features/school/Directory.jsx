import Fees from "./Fees";
import { useState } from "react";
import { school, kes } from "../../api/school.api";
import { Panel, List, Field, Load, Placement, PlanPicker, SaveForm, Check, Picker } from "./Common";
import { Clinical, Documents } from "./Privacy";
import { useSchool, usePlacement } from "./useSchool";
import { Dialog } from "./Common";
import StatusBadge from "../../components/ui/StatusBadge";
import Tabs from "../../components/ui/Tabs";
import { RecordPicker } from "../academic/AcademicCommon";

function Identity({ student: s }) {
  const path = "students/" + s.id;
  return (
    <div className="space-y-5">
      <SaveForm
        label="Update profile"
        submit={(v) => {
          const body = Object.fromEntries(Object.entries(v).filter(([, value]) => value));
          if (v.entry_mark) body.entry_mark = Number(v.entry_mark);
          if (!Object.keys(body).length) throw Error("Enter a profile value.");
          return school(path, body, "patch");
        }}
      >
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
function Enrollments({ student: s, plans }) {
  const [chosen, setChosen] = useState("");
  const plan = plans.find((p) => p.id === chosen);
  const choice = usePlacement(plan);
  return (
    <>
      {s.enrollments.map((e) => (
        <div key={e.id} className="rounded-lg bg-slate-50 p-4 space-y-1">
          <strong>
            {e.stream} · {e.starts_on} – {e.ends_on || "Open"}
          </strong>
          <p>
            {e.ending_reason} {e.ending_reason_detail}
          </p>
          {e.invoice_id && (
            <>
              <p>
                {e.curriculum} · {e.residence} · {e.allocation_ids.length} subjects
              </p>
              <p>
                Invoice {kes(e.amount)} · Admission credit {kes(e.admission_credit)} · Balance{" "}
                {kes(e.balance ?? (e.amount - e.admission_credit))}
              </p>
            </>
          )}
        </div>
      ))}
      {s.status === "ACTIVE" && !s.enrollments.some((e) => !e.ends_on) && (
        <SaveForm
          label="Enroll existing student"
          disabled={!choice.ready}
          confirm="Create a placement, full invoice and subject assignments?"
          submit={(v) =>
            school("students/" + s.id + "/enrollments", { ...v, class_id: v.class_id || undefined })
          }
        >
          <PlanPicker plans={plans} value={chosen} onChange={(e) => setChosen(e.target.value)} />
          {plan && <Placement key={chosen} choice={choice} />}
          <Field
            label="Residence"
            name="residence"
            options={["DAY", "BOARDING"]}
            defaultValue={s.residence ?? ""}
          />
          <Field label="Reason" name="reason" maxLength={500} />
        </SaveForm>
      )}
    </>
  );
}
function Profile({ id, plans, close }) {
  const q = useSchool("students/" + id),
    [tab, set] = useState("Profile");
  return (
    <Dialog title="Student record" width="xl" onClose={close}>
      <Load query={q}>
        {(s) => (
          <div className="space-y-4 text-sm">
            <h3 className="font-semibold text-lg">
              {s.first_name} {s.last_name} <StatusBadge status={s.status} />
            </h3>
            <p>
              {s.admission_number} · Born {s.date_of_birth || "Unknown"}
            </p>
            <Tabs
              tabs={["Profile", "Enrollments", "Fees", "Guardians", "Status", "Documents", "Clinical"].map((key) => ({
                key,
                label: key,
              }))}
              active={tab}
              onChange={set}
              ariaLabel="Student record"
            />
            <div role="tabpanel" id={"tabpanel-" + tab} aria-labelledby={"tab-" + tab} className="space-y-4">
              {tab === "Profile" && <Identity student={s} />}
              {tab === "Enrollments" && <Enrollments student={s} plans={plans} />}
              {tab === "Fees" && <Fees student={s} plans={plans} />}
              {tab === "Guardians" &&
                (!s.guardians.length ? (
                  <p>No active verified guardians.</p>
                ) : (
                  s.guardians.map((g) => (
                    <SaveForm
                      key={g.relationship_id}
                      label="Save guardian roles"
                      submit={(v) =>
                        school(
                          "students/" + id + "/guardians/" + g.relationship_id + "/roles",
                          {
                            primary_payer: !!v.primary_payer,
                            emergency_contact: !!v.emergency_contact,
                            authorized_pickup: !!v.authorized_pickup,
                          },
                          "put",
                        )
                      }
                    >
                      <strong>
                        {g.first_name} {g.last_name} · {g.relationship_type}
                      </strong>
                      <p>{[g.phone, g.email].filter(Boolean).join(" · ")}</p>
                      {["primary_payer", "emergency_contact", "authorized_pickup"].map((k) => (
                        <Check key={k} label={k.replaceAll("_", " ")} name={k} defaultChecked={g[k]} />
                      ))}
                    </SaveForm>
                  ))
                ))}
              {tab === "Status" && (
                <>
                  {s.status_history.map((h, i) => (
                    <p key={i}>
                      {h.effective_on} · {h.status} · {h.reason}
                    </p>
                  ))}
                  {["ACTIVE", "SUSPENDED"].includes(s.status) && (
                    <SaveForm
                      key={s.status}
                      label="Change status"
                      confirm="Apply this status? Transfers, graduation and dropout archive the student."
                      submit={(v) => school("students/" + id + "/status", v)}
                    >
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
export function Directory({ plans }) {
  const [id, set] = useState("");
  return (
    <Panel title="Student directory">
      <RecordPicker kind="learners" label="Student by name or admission number" value={id} onChange={set} />
      <List
        path="students"
        filter="status"
        values={["ACTIVE", "SUSPENDED", "TRANSFERRED", "GRADUATED", "DROPPED_OUT", "INACTIVE"]}
      >
        {(rows) => (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-40">
                  <strong>
                    {r.first_name} {r.last_name}
                  </strong>
                  <p className="text-slate-500">{r.admission_number}</p>
                </div>
                <StatusBadge status={r.status} />
                <button className="btn-secondary" onClick={() => set(r.id)}>
                  View record
                </button>
              </li>
            ))}
          </ul>
        )}
      </List>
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
      {classId && (
        <Load query={roster} empty="No current students available.">
          {(rows) =>
            rows.map((r) => (
              <div className="space-y-3 border-b py-3" key={r.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {r.first_name} {r.last_name} · {r.admission_number}
                  </strong>
                  <button className="btn-secondary" onClick={() => set(r.id === id ? "" : r.id)}>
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
