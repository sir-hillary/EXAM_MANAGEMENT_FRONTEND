import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Dialog from "../../components/ui/Dialog";
import { hrOptions, saveHR } from "../../api/hr.api";

const titles = {
  add: "Register staff",
  edit: "Edit profile",
  department: "Department",
  employ: "Add employment",
  end: "End employment",
  attendance: "Record attendance",
  leave: "Request leave",
  decision: "Leave decision",
};
function Choice({ label, name, options, value = "", onChange }) {
  return (
    <label>
      {label}
      <select required name={name} defaultValue={value} onChange={onChange}>
        <option value="">Choose…</option>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
const choices = (values) => values.split(" ").map((v) => [v, v.replaceAll("_", " ")]);
function Reason() {
  return (
    <label>
      Reason
      <textarea
        name="reason"
        required
        maxLength={500}
        placeholder="Avoid sensitive personal or clinical details"
      />
    </label>
  );
}
function Profile({ row, people, userId }) {
  const [linked, setLinked] = useState(row ? !!row.teacher_id : true);
  const teachers = useQuery({
    queryKey: ["hr", userId, "teachers"],
    queryFn: () => hrOptions("teachers"),
    enabled: linked && !row,
    retry: false,
  });
  const used = new Set(people.map((p) => p.teacher_id));
  return (
    <>
      {!row && (
        <>
          <label>
            Profile type
            <select
              value={linked ? "teacher" : "other"}
              onChange={(e) => setLinked(e.target.value === "teacher")}
            >
              <option value="teacher">Existing teacher</option>
              <option value="other">Non-teaching staff</option>
            </select>
          </label>
          <label>
            Staff code
            <input name="staff_code" required maxLength={40} placeholder="HR-001" />
          </label>
          {linked &&
            (teachers.isError ? (
              <button type="button" onClick={() => teachers.refetch()}>
                Retry teacher list
              </button>
            ) : teachers.data ? (
              <Choice
                name="teacher_id"
                label="Teacher"
                options={teachers.data
                  .filter((t) => !used.has(t.id))
                  .map((t) => [
                    t.id,
                    [
                      t.first_name,
                      t.last_name,
                      t.employee_number || t.email || t.id,
                      !t.is_active ? "(inactive)" : "",
                    ].join(" "),
                  ])}
              />
            ) : (
              <p>Loading teachers…</p>
            ))}
        </>
      )}
      {linked ? (
        <p>Manage teacher names, email and account access in Teaching.</p>
      ) : (
        <>
          <label>
            First name
            <input required maxLength={100} name="first_name" defaultValue={row?.first_name} />
          </label>
          <label>
            Last name
            <input required maxLength={100} name="last_name" defaultValue={row?.last_name} />
          </label>
          <label>
            Email (optional)
            <input type="email" name="email" defaultValue={row?.email ?? ""} />
          </label>
        </>
      )}
      <label>
        Phone (optional)
        <input type="tel" name="phone" defaultValue={row?.phone ?? ""} maxLength={26} />
      </label>
    </>
  );
}

export default function StaffForm({ editor, close, people, departments, on, userId }) {
  const { action, row, decision } = editor;
  const [start, setStart] = useState(row?.starts_on);
  const [notice, setNotice] = useState("");
  const [fixed, setFixed] = useState(false);
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body) => saveHR(editor, body),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["hr"] });
      toast.success("HR record saved");
      close();
    },
  });
  const person = people.find((p) => p.id === (action === "edit" ? row?.id : row?.staff_id));
  function submit(e) {
    e.preventDefault();
    if (save.isPending) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const k of Object.keys(data)) data[k] = data[k].trim() || null;
    if (action === "add" && !data.teacher_id && !data.first_name) {
      setNotice("Select an available teacher or enter a non-teaching staff name.");
      return;
    }
    setNotice("");
    if (action === "department" && row) data.is_active = data.is_active === "true";
    if (action === "decision") data.status = decision;
    save.mutate(data);
  }
  return (
    <Dialog
      title={titles[action]}
      busy={save.isPending}
      onClose={close}
      headerAction={
        <button disabled={save.isPending} className="btn-secondary" onClick={close}>
          Cancel
        </button>
      }
    >
      <form onSubmit={submit}>
        <fieldset disabled={save.isPending} className="hr-fields">
          {person && (
            <strong>
              {person.first_name} {person.last_name} · {person.staff_code}
            </strong>
          )}
          {["add", "edit"].includes(action) && <Profile row={row} people={people} userId={userId} />}
          {action === "department" && (
            <>
              <label>
                Department name
                <input required name="name" defaultValue={row?.name} maxLength={100} />
              </label>
              {row && (
                <Choice
                  name="is_active"
                  label="Availability"
                  value={String(row.is_active)}
                  options={[
                    ["true", "Active"],
                    ["false", "Inactive"],
                  ]}
                />
              )}
            </>
          )}
          {["employ", "leave", "attendance"].includes(action) &&
            (person ? (
              <input type="hidden" name="staff_id" value={person.id} />
            ) : (
              <Choice
                name="staff_id"
                label="Staff member"
                options={people.map((p) => [p.id, p.first_name + " " + p.last_name + " · " + p.staff_code])}
              />
            ))}
          {action === "employ" && (
            <>
              <Choice
                name="department_id"
                label="Department"
                options={departments.filter((d) => d.is_active).map((d) => [d.id, d.name])}
              />
              <label>
                Job title
                <input required name="job_title" maxLength={100} />
              </label>
              <Choice
                name="contract_type"
                label="Contract type"
                options={choices("PERMANENT FIXED_TERM PART_TIME CASUAL INTERNSHIP")}
                onChange={(e) => setFixed(e.target.value === "FIXED_TERM")}
              />
            </>
          )}
          {action === "leave" && (
            <Choice
              label="Leave type"
              name="leave_type"
              options={choices("ANNUAL SICK MATERNITY PATERNITY COMPASSIONATE UNPAID OTHER")}
            />
          )}
          {["leave", "employ"].includes(action) && (
            <label>
              Starts on
              <input required name="starts_on" type="date" onChange={(e) => setStart(e.target.value)} />
            </label>
          )}
          {action === "end" && (
            <p>
              {row.job_title} · From {row.starts_on}. Ending employment keeps the login unchanged.
            </p>
          )}
          {["leave", "employ", "end"].includes(action) && (
            <label>
              Ends on {action === "employ" && !fixed ? "(optional)" : ""}
              <input
                type="date"
                required={action !== "employ" || fixed}
                name="ends_on"
                min={start}
                max={row?.ends_on ?? undefined}
              />
            </label>
          )}
          {action === "attendance" && (
            <>
              <label>
                Work date
                <input
                  type="date"
                  name="work_date"
                  defaultValue={row?.work_date || on}
                  readOnly={!!row?.work_date}
                  required
                />
              </label>
              <Choice
                name="status"
                label="Attendance status"
                value={row?.status}
                options={choices("PRESENT LATE ABSENT EXCUSED")}
              />
              <p>Saving replaces any existing mark for this date.</p>
            </>
          )}
          {action === "decision" && (
            <p>
              Set {row.leave_type} leave to <strong>{decision}</strong> · {row.starts_on} – {row.ends_on}
            </p>
          )}
          {["decision", "end", "leave"].includes(action) && <Reason />}
          {notice && <p role="alert">{notice}</p>}
          {save.error && (
            <div role="alert" className="text-red-800">
              {save.error.message}
              {save.error.fields?.map((f, i) => (
                <p key={i}>
                  {f.field} · {f.message}
                </p>
              ))}
            </div>
          )}
          <button className="btn-primary">
            {save.isPending
              ? "Saving…"
              : action === "decision"
                ? "Confirm decision"
                : action === "end"
                  ? "Confirm end"
                  : "Save record"}
          </button>
        </fieldset>
      </form>
    </Dialog>
  );
}
