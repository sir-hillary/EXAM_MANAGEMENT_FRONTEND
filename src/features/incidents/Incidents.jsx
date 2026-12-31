import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardList } from "lucide-react";
import client from "../../api/client";
import { attendanceApi } from "../../api/attendance.api";
import { useAuth } from "../../context/AuthContext";
import ManagementDirectory from "../academic/ManagementDirectory";
import Pagination from "../../components/ui/Pagination";
import { nairobiDay } from "../dashboard/analytics";
import "../daily.css";

const outcomes = ["NO_ACTION", "WARNING_ISSUED", "MISCONDUCT_CONFIRMED", "REFERRED"];
const label = (v) => v?.replaceAll("_", " ") || "—";
const person = (r) => [r.first_name, r.last_name, r.admission_number].filter(Boolean).join(" ");
function Notice({ query }) {
  if (query.isLoading) return <p role="status">Loading…</p>;
  if (query.error)
    return (
      <p role="alert" className="text-red-800">
        {query.error.response?.data?.error || query.error.message}{" "}
        {query.refetch && (
          <button className="btn-secondary" onClick={() => query.refetch()}>
            Retry
          </button>
        )}
      </p>
    );
  return null;
}

function Report({ scope, save }) {
  const [date, setDate] = useState(nairobiDay);
  const [group, choose] = useState("");
  const [page, setPage] = useState(1);
  const [rosterPage, go] = useState(1);
  const classes = useQuery({
    queryKey: [...scope, "classes", page],
    queryFn: () => attendanceApi.listClasses({ page, limit: 50 }),
    gcTime: 0,
  });
  const roster = useQuery({
    queryKey: [...scope, "roster", date, group, rosterPage],
    enabled: !!group && !!date,
    gcTime: 0,
    queryFn: () =>
      attendanceApi.listClassLearners(group, { attendance_date: date, page: rosterPage, limit: 50 }),
  });
  return (
    <section className="space-y-4 bg-white p-4">
      <h2 className="font-semibold">New incident report</h2>
      <p>
        Choose a learner from an authorized class for the incident date. Describe what you observed. The
        learner can read this report.
      </p>
      <Notice query={classes} />
      <Notice query={roster} />
      <form className="space-y-4" onSubmit={(e) => save(e, "", "Submit this permanent incident report?")}>
        <div className="grid gap-3 md:grid-cols-3">
          <label>
            Incident date
            <input
              className="input-field"
              type="date"
              name="incident_date"
              required
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                go(1);
              }}
            />
          </label>
          <div>
            <label>
              Class
              <select
                className="input-field"
                required
                value={group}
                onChange={(e) => {
                  choose(e.target.value);
                  go(1);
                }}
              >
                <option value="">Choose class</option>
                {classes.data?.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.class_name} · {c.academic_year_code}
                  </option>
                ))}
              </select>
            </label>
            {classes.data?.meta?.total_pages > 1 && (
              <Pagination
                meta={classes.data.meta}
                page={page}
                setPage={(p) => {
                  setPage(p);
                  choose("");
                  go(1);
                }}
              />
            )}
          </div>
          <div>
            <label>
              Learner
              <select
                key={[date, group, rosterPage].join("/")}
                className="input-field"
                name="learner_id"
                required
              >
                <option value="">Choose learner</option>
                {roster.data?.data.map((r) => (
                  <option key={r.learner_id} value={r.learner_id}>
                    {person(r)}
                  </option>
                ))}
              </select>
            </label>
            {roster.data?.meta?.total_pages > 1 && (
              <Pagination meta={roster.data.meta} page={rosterPage} setPage={go} />
            )}
          </div>
        </div>
        <label className="block">
          Report title
          <input className="input-field" name="title" required maxLength={200} />
        </label>
        <label className="block">
          Description
          <textarea className="input-field" name="description" required rows={5} maxLength={2000} />
        </label>
        <button className="btn-primary" disabled={!roster.isSuccess}>
          Submit report
        </button>
      </form>
    </section>
  );
}

function Detail({ scope, id, admin, learner, save }) {
  const [history, show] = useState(false);
  const path = "/incidents/" + id;
  const detail = useQuery({
    queryKey: [...scope, "detail", id],
    queryFn: async () => (await client.get(path)).data.data,
    gcTime: 0,
  });
  const events = useQuery({
    queryKey: [...scope, "events", id],
    enabled: admin && history,
    queryFn: async () => (await client.get(path + "/events")).data.data,
    gcTime: 0,
  });
  const r = detail.data;
  if (!r || detail.error) return <Notice query={detail} />;
  return (
    <section className="space-y-4 bg-white p-5">
      <div>
        <span className="daily-pill">{label(r.status)}</span>
        <h2 className="mt-3 text-xl font-semibold">{r.title}</h2>
        <p>
          {person(r)} · {r.class_name} · {r.incident_date}
        </p>
      </div>
      <p className="whitespace-pre-wrap">{r.description}</p>
      <h3 className="font-bold">Learner responses</h3>
      {!r.responses.length && <p>No responses yet.</p>}
      {r.responses.map((a) => (
        <blockquote key={a.id} className="rounded-xl bg-slate-50 p-3 whitespace-pre-wrap">
          <time className="block text-xs">{new Date(a.submitted_at).toLocaleString()}</time>
          {a.response_text}
        </blockquote>
      ))}
      {r.finding && (
        <div className="rounded-xl bg-teal-50 p-4">
          <h3 className="font-semibold">Finding · {label(r.finding.outcome)}</h3>
          <p className="whitespace-pre-wrap">{r.finding.finding_text}</p>
        </div>
      )}
      {learner && ["REPORTED", "UNDER_REVIEW"].includes(r.status) && (
        <form
          className="space-y-2"
          onSubmit={(e) => save(e, "/responses", "Submit your response? You cannot edit it later.")}
        >
          <label>
            Your response
            <textarea name="response_text" className="input-field" rows={4} required maxLength={2000} />
          </label>
          <button className="btn-primary">Submit response</button>
        </form>
      )}
      {admin && r.status === "REPORTED" && (
        <form onSubmit={(e) => save(e, "/start-review", "Start reviewing this report?")}>
          <button className="btn-primary">Start review</button>
        </form>
      )}
      {admin && r.status === "UNDER_REVIEW" && (
        <form
          className="space-y-3"
          onSubmit={(e) => save(e, "/resolve", "Resolve this report? The finding is permanent.")}
        >
          <label className="block">
            Outcome
            <select className="input-field" required name="outcome">
              <option value="">Choose outcome</option>
              {outcomes.map((o) => (
                <option key={o} value={o}>
                  {label(o)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Finding
            <textarea className="input-field" name="finding_text" rows={4} required maxLength={2000} />
          </label>
          <button className="btn-primary">Resolve incident</button>
        </form>
      )}
      {admin && (
        <div>
          <button className="btn-secondary" aria-expanded={history} onClick={() => show(!history)}>
            Event history
          </button>
          {history && (
            <>
              <Notice query={events} />
              {events.data?.map((a) => (
                <p className="py-2" key={a.id}>
                  {label(a.event_type)} · {new Date(a.occurred_at).toLocaleString()}
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default function Incidents() {
  const { role, roles = [], user } = useAuth();
  const has = (...names) => names.includes(role);
  const admin = has("admin", "SCHOOL_ADMIN");
  const staff = admin || has("teacher", "TEACHER");
  const learner = !staff && has("learner", "LEARNER");
  const scope = ["incidents", user?.id ?? user?.email, role, roles];
  const cache = useQueryClient();
  const [id, open] = useState("");
  const [status, filter] = useState("");
  const [page, setPage] = useState(1);
  const layout = useState(true);
  const list = useQuery({
    queryKey: [...scope, "list", status, page],
    gcTime: 0,
    enabled: !id,
    queryFn: async () =>
      (await client.get("/incidents", { params: { page, limit: 20, ...(status ? { status } : {}) } })).data,
  });
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: ({ path, body }) => client.post(path, body),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: scope });
      open("");
      filter("");
      setPage(1);
    },
  });
  function save(e, suffix, message) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    if (!mutation.isPending && window.confirm(message))
      mutation.mutate({ path: "/incidents" + (id === "new" ? "" : "/" + id) + suffix, body });
  }
  return (
    <div className="daily-home space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="daily-kicker">Student support</p>
          <h1>Incidents</h1>
        </div>
        {id ? (
          <button
            disabled={mutation.isPending}
            className="btn-secondary"
            onClick={() => {
              open("");
              mutation.reset();
            }}
          >
            Back to reports
          </button>
        ) : (
          staff && (
            <button
              className="btn-primary"
              onClick={() => {
                mutation.reset();
                open("new");
              }}
            >
              Report incident
            </button>
          )
        )}
      </header>
      <p className="text-sm">
        Reports are allegations. Administrators record findings separately. Decisions here leave attendance
        and marks unchanged.
      </p>
      <Notice query={mutation} />
      {mutation.isSuccess && !id && <p role="status">Incident record updated.</p>}
      <fieldset className="min-w-0" disabled={mutation.isPending}>
        {id === "new" && staff ? (
          <Report scope={scope} save={save} />
        ) : id ? (
          <Detail scope={scope} id={id} admin={admin} learner={learner} save={save} />
        ) : (
          <section className="bg-white p-4 space-y-4">
            <label className="block max-w-sm">
              Report status
              <select
                className="input-field"
                value={status}
                onChange={(e) => {
                  filter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All reports</option>
                {["REPORTED", "UNDER_REVIEW", "RESOLVED"].map((v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            </label>
            <Notice query={list} />
            {list.isSuccess && (
              <>
                <ManagementDirectory
                  layout={layout}
                  icon={ClipboardList}
                  primary="title"
                  meta={list.data.meta}
                  data={list.data.data}
                  emptyMessage="No matching reports."
                  columns={[
                    { key: "title", header: "Report" },
                    { key: "incident_date", header: "Date" },
                    { key: "learner", header: "Learner", render: person },
                    { key: "class_name", header: "Class" },
                    {
                      key: "status",
                      header: "Status",
                      render: (r) => <span className="daily-pill">{label(r.status)}</span>,
                    },
                    { key: "outcome", header: "Outcome", render: (r) => label(r.outcome) },
                  ]}
                  actions={(r) => (
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        mutation.reset();
                        open(r.id);
                      }}
                    >
                      View report
                    </button>
                  )}
                />
                <Pagination meta={list.data.meta} page={page} setPage={setPage} />
              </>
            )}
          </section>
        )}
      </fieldset>
    </div>
  );
}
