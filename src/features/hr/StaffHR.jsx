import { hasDuty } from "../settings/accessRules";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UsersRound, Building2, CalendarCheck, Inbox, Plus } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { hrOptions, listHR } from "../../api/hr.api";
import Tabs from "../../components/ui/Tabs";
import Pagination from "../../components/ui/Pagination";
import StaffForm from "./StaffForm";
import "./hr.css";

const tabs = [
  { key: "staff", label: "Directory", action: "add", button: "Register staff" },
  { key: "departments", label: "Departments", action: "department", button: "Add department" },
  { key: "employment", label: "Employment", action: "employ", button: "Add employment" },
  { key: "attendance", label: "Attendance", action: "attendance", button: "Record attendance" },
  { key: "leave", label: "Leave", action: "leave", button: "Request leave" },
];
const name = (p) => (p ? p.first_name + " " + p.last_name + " · " + p.staff_code : "Unknown staff member");
const text = (s) => s?.replaceAll("_", " ");
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function Record({ admin, mark, row, tab, open, person, department, showJobs }) {
  const r = row;
  const actions = {
    PENDING: [
      ["Approve", "APPROVED"],
      ["Reject", "REJECTED"],
      ["Cancel request", "CANCELLED"],
    ],
    APPROVED: [["Cancel leave", "CANCELLED"]],
  };
  return (
    <article className="settings-box space-y-2 text-sm">
      <h2>{tab === "departments" ? r.name : name(tab === "staff" ? r : person)}</h2>
      {tab === "staff" && (
        <>
          <p>{r.job_title ? r.job_title + " · " + r.department_name : "No employment on selected date"}</p>
          <p>
            {r.teacher_id
              ? "Teacher · " +
                (r.employee_number || "Linked") +
                (r.teacher_active ? "" : " · Inactive profile")
              : "Non-teaching staff"}
          </p>
          <p>{[r.email, r.phone].filter(Boolean).join(" · ")}</p>
          <div className="flex flex-wrap gap-2">
          {(admin) && (<button className="btn-secondary" onClick={() => open("edit", r)}>
              Edit profile
            </button>)}
            <button className="btn-secondary" onClick={() => showJobs(r.id)}>
              Employment history
            </button>
          </div>
        </>
      )}
      {tab === "departments" && (
        <>
          <p>{r.is_active ? "Active" : "Inactive"}</p>
          {(admin) && (<button className="btn-secondary" onClick={() => open("department", r)}>
            Edit department
          </button>)}
        </>
      )}
      {tab === "employment" && (
        <>
          <p>
            {r.job_title} · {department}
          </p>
          <p>
            {text(r.contract_type)} · {r.starts_on} – {r.ends_on || "Open end"}
          </p>
          {r.ending_reason ? (
            <p>Ended · {r.ending_reason}</p>
          ) : (
          admin && (<button className="btn-secondary" onClick={() => open("end", r)}>
              End employment
            </button>)
          )}
        </>
      )}
      {tab === "attendance" && (
        <>
          <p>
            {r.work_date} · <strong>{r.status}</strong>
          </p>
          {(mark) && (<button className="btn-secondary" onClick={() => open("attendance", r)}>
            Correct mark
          </button>)}
        </>
      )}
      {tab === "leave" && (
        <>
          <p>
            {r.leave_type} · <strong>{r.status}</strong>
          </p>
          <p>
            {r.starts_on} – {r.ends_on}
          </p>
          <details>
            <summary className="cursor-pointer py-2 text-teal-800">View reasons</summary>
            <p>{r.reason}</p>
            {r.decision_reason && <p>Decision · {r.decision_reason}</p>}
            {r.cancellation_reason && <p>Cancellation · {r.cancellation_reason}</p>}
          </details>
          <div className="flex flex-wrap gap-2">
            {admin && actions[r.status]?.map(([label, status]) => (
              <button
                key={status}
                className={status === "APPROVED" ? "btn-primary" : "btn-secondary"}
                onClick={() => open("decision", r, status)}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

function Workspace({ userId, admin, mark }) {
  const cache = useQueryClient();
  const [on, setOn] = useState(today);
  const [editor, setEditor] = useState(null);
  const [tab, setTab] = useState("staff");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const current = tabs.find((t) => t.key === tab);
  const scope = ["hr", userId];
  const people = useQuery({
    queryKey: [...scope, "staff", on],
    queryFn: () => hrOptions("staff", { on }),
    retry: false,
  });
  const departments = useQuery({
    queryKey: [...scope, "departments"],
    queryFn: () => hrOptions("departments"),
    retry: false,
  });
  const daily = useQuery({
    queryKey: [...scope, "attendance", on],
    queryFn: () => hrOptions("attendance", { on }),
    retry: false,
  });
  const away = useQuery({
    queryKey: [...scope, "approved", on],
    queryFn: () => hrOptions("leave", { on, status: "APPROVED" }),
    retry: false,
  });
  const pending = useQuery({
    queryKey: [...scope, "pending"],
    queryFn: () => listHR("leave", { status: "PENDING", limit: 1 }),
    retry: false,
  });
  const remote = tab === "employment" || tab === "leave";
  const params = { ...filters, page, limit: 12 };
  const records = useQuery({
    queryKey: [...scope, "records", tab, params],
    queryFn: () => listHR(tab, params),
    enabled: remote,
    retry: false,
  });
  function navigate(next, initial = {}) {
    setTab(next);
    setPage(1);
    setFilters(initial);
  }
  function filter(key, value) {
    const next = { ...filters };
    if (value) next[key] = value;
    else delete next[key];
    setFilters(next);
    setPage(1);
  }
  function open(action, row, decision) {
    setEditor({ action, row, decision });
  }
  const queries = [people, departments, daily, away, pending];
  const failed = queries.some((q) => q.isError);
  if (failed || queries.some((q) => !q.data))
    return (
      <section className="settings-box space-y-3">
        <h1>Staff & HR</h1>
        {failed ? (
          <>
            <p role="alert">
              HR data is unavailable. Check the backend connection and migration 028 before editing.
            </p>
            <button className="btn-secondary" onClick={() => cache.invalidateQueries({ queryKey: scope })}>
              Retry HR
            </button>
          </>
        ) : (
          <p role="status">Loading staff records…</p>
        )}
      </section>
    );
  const prerequisite =
    ["employment", "attendance", "leave"].includes(tab) && !people.data.length
      ? "Register a staff member in Directory first."
      : tab === "employment" && !departments.data.some((d) => d.is_active)
        ? "Add or activate a department before adding employment."
        : "";
  const staffMap = new Map(people.data.map((p) => [p.id, p]));
  const deptMap = new Map(departments.data.map((d) => [d.id, d.name]));
  const search = filters.search?.toLowerCase() || "";
  const local =
    tab === "staff"
      ? people.data.filter(
          (p) =>
            (!filters.department_id || p.department_id === filters.department_id) &&
            [name(p), p.employee_number, p.job_title].some((v) => v?.toLowerCase().includes(search)),
        )
      : tab === "departments"
        ? departments.data
        : daily.data.filter((r) => !filters.staff_id || r.staff_id === filters.staff_id);
  const meta = remote
    ? records.data?.meta
    : { total: local.length, total_pages: Math.ceil(local.length / 12) };
  const rows = remote ? records.data?.data : local.slice((page - 1) * 12, page * 12);
  const cards = [
    [UsersRound, "Staff profiles", people.data.length, "staff"],
    [Building2, "Departments", departments.data.length, "departments"],
    [CalendarCheck, "Marked on date", daily.data.length, "attendance"],
    [Inbox, "Pending leave", pending.data.meta.total, "leave"],
  ];
  return (
    <div className="hr-home mx-auto max-w-7xl space-y-4">
      <header className="settings-banner flex flex-wrap items-center justify-between gap-4">
        <div>
          <p>School management</p>
          <h1>Staff & HR</h1>
        </div>
        <label className="text-sm">
          Directory & register date
          <input
            className="input-field mt-1 block"
            type="date"
            value={on}
            onChange={(e) => {
              if (e.target.value) {
                setOn(e.target.value);
                setPage(1);
              }
            }}
          />
        </label>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([Icon, label, count, target]) => (
          <button
            key={target}
            className="settings-box text-left hover:border-teal-700"
            onClick={() => navigate(target, target === "leave" ? { status: "PENDING" } : {})}
          >
            <Icon size={20} className="float-right text-teal-700" />
            <strong className="block text-2xl">{count}</strong>
            <span className="text-sm text-slate-600">{label}</span>
          </button>
        ))}
      </div>
      <Tabs active={tab} tabs={tabs} onChange={navigate} ariaLabel="HR workspace" />
      <section className="space-y-4" role="tabpanel" aria-labelledby={"tab-" + tab}>
        <div className="flex flex-wrap items-end gap-3">
          {tab === "staff" ? (
            <>
              <label>
                Search staff
                <input
                  className="input-field block"
                  type="search"
                  value={filters.search || ""}
                  onChange={(e) => filter("search", e.target.value)}
                  placeholder="Name, code or job title"
                />
              </label>
              <label>
                Department
                <select
                  className="input-field block"
                  value={filters.department_id || ""}
                  onChange={(e) => filter("department_id", e.target.value)}
                >
                  <option value="">All departments</option>
                  {departments.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            tab !== "departments" && (
              <label>
                Staff member
                <select
                  className="input-field block"
                  value={filters.staff_id || ""}
                  onChange={(e) => filter("staff_id", e.target.value)}
                >
                  <option value="">All staff</option>
                  {people.data.map((p) => (
                    <option key={p.id} value={p.id}>
                      {name(p)}
                    </option>
                  ))}
                </select>
              </label>
            )
          )}
          {tab === "leave" && (
            <label>
              Leave status
              <select
                className="input-field block"
                value={filters.status || ""}
                onChange={(e) => filter("status", e.target.value)}
              >
                <option value="">All requests</option>
                {["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          {(admin || (tab==="attendance" && mark)) && (<button
            className="btn-primary sm:ml-auto"
            disabled={!!prerequisite}
            onClick={() =>
              open(current.action, filters.staff_id ? { staff_id: filters.staff_id } : undefined)
            }
          >
            <Plus size={17} />
            {current.button}
          </button>)}
        </div>
        {prerequisite && <p>{prerequisite}</p>}
        {tab === "attendance" && (
          <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
            <strong>Approved leave · {on}</strong>
            <p>
              {away.data
                .filter((l) => !filters.staff_id || filters.staff_id === l.staff_id)
                .map((l) => name(staffMap.get(l.staff_id)))
                .join(", ") || "None"}
            </p>
            Missing marks do not imply absence.
          </div>
        )}
        {remote && records.isError ? (
          <button className="btn-secondary" onClick={() => records.refetch()}>
            Retry records
          </button>
        ) : !rows ? (
          <p role="status">Loading records…</p>
        ) : (
          <>
            {!rows.length && <p className="settings-box">No matching records.</p>}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((r) => (
                <Record admin={admin} mark={mark}
                  key={r.id}
                  row={r}
                  tab={tab}
                  open={open}
                  person={staffMap.get(r.staff_id)}
                  department={deptMap.get(r.department_id)}
                  showJobs={(staff_id) => navigate("employment", { staff_id })}
                />
              ))}
            </div>
            <Pagination meta={meta} page={page} setPage={setPage} />
          </>
        )}
      </section>
      {editor && (admin || (mark && editor.action==="attendance")) && (
        <StaffForm
          userId={userId}
          editor={editor}
          close={() => setEditor(null)}
          people={people.data}
          departments={departments.data}
          on={on}
        />
      )}
    </div>
  );
}

export default function StaffHR() {
  const { role, user, access } = useAuth();
  const admin = ["admin", "SCHOOL_ADMIN"].includes(role);
  return admin || hasDuty(access,"hr.read") ? (
    <Workspace admin={admin} mark={admin || hasDuty(access,"hr.attendance")} key={user?.id} userId={user?.id} />
  ) : (
    <p role="alert">Administrator access required.</p>
  );
}
