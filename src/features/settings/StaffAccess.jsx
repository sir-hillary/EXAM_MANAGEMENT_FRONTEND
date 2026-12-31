import SessionControl from "./SessionControl";
import { TeacherInvitations } from "../teaching/TeacherInvitations";
import { listHR } from "../../api/hr.api";
import StaffSecurity from "./StaffSecurity";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, ChevronRight } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { accessApi, scopeOptions } from "../../api/access.api";
import { teachingApi } from "../../api/teaching.api";
import Dialog from "../../components/ui/Dialog";
import Pagination from "../../components/ui/Pagination";
import { describePermissions, roleLabel, scopeLabel } from "./accessRules";

function Notice({ query }) {
  if (query.isPending) return <p role="status">Loading…</p>;
  if (query.isError)
    return (
      <p role="alert">
        {query.error.message}{" "}
        <button type="button" className="btn-secondary" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    );
  return null;
}
function useScopes(scope) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["access-options", user.id, scope],
    queryFn: () => scopeOptions(scope),
    enabled: !!scope && scope !== "school",
    retry: false,
    gcTime: 0,
  });
}
function ScopeName({ role, row }) {
  const options = useScopes(role?.scope);
  return (
    <span className="break-all">
      {row.scope_id
        ? options.data?.find((s) => s.id === row.scope_id)?.label || row.scope_id
        : "Whole school"}
    </span>
  );
}

function Change({ person, roles, remove, close, saved, stage }) {
  const [code, setCode] = useState(remove?.role_code || "");
  const [scope, setScope] = useState("");
  const [reason, setReason] = useState("");
  const role = roles.find((r) => r.role_code === code);
  const options = useScopes(role?.scope);
  const scoped = role && role.scope !== "school";
  const selected = options.data?.find((s) => s.id === scope && s.active);
  const ready = reason.trim() && (remove || (role && (!scoped || (options.isSuccess && selected))));
  const change = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: () =>
      remove
        ? accessApi.revoke(person.id, remove.id, reason.trim())
        : accessApi.grant(person.id, {
            role_code: code,
            reason: reason.trim(),
            ...(scoped ? { scope_id: scope } : {}),
          }),
    onSuccess: saved,
  });
  return (
    <Dialog
      title={remove ? "Revoke responsibility" : "Grant responsibility"}
      busy={change.isPending}
      onClose={close}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready || change.isPending) return;
          if (stage) stage({role_code:code, reason:reason.trim(), ...(scoped ? {scope_id:scope} : {})});
          else change.mutate();
        }}
      >
        <fieldset className="space-y-3" disabled={change.isPending}>
          <div className="rounded-xl bg-slate-50 p-3">
            <strong>{person.name}</strong>
            <p className="break-all text-xs">{person.id}</p>
          </div>
          {remove ? (
            <div>
              <strong>{roleLabel(code)}</strong> · <ScopeName role={role} row={remove} />
              <p>Only this responsibility will be revoked. Other roles and login access remain unchanged.</p>
            </div>
          ) : (
            <>
              <label className="block">
                Responsibility
                <select
                  className="input-field"
                  required
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setScope("");
                  }}
                >
                  <option value="">Choose a responsibility</option>
                  {roles.map((r) => (
                    <option key={r.role_code} value={r.role_code}>
                      {roleLabel(r.role_code)}
                    </option>
                  ))}
                </select>
              </label>
              {scoped && (
                <>
                  <Notice query={options} />
                  <label className="block">
                    {scopeLabel[role.scope]}
                    <select
                      className="input-field"
                      required
                      value={scope}
                      onChange={(e) => setScope(e.target.value)}
                    >
                      <option value="">Choose an active {scopeLabel[role.scope].toLowerCase()}</option>
                      {options.data
                        ?.filter((s) => s.active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  {options.isSuccess && !options.data.some((s) => s.active) && (
                    <p>No active choices available.</p>
                  )}
                </>
              )}
              {role && (
                <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                  <strong>{selected?.label || scopeLabel[role.scope]}</strong>
                  <p>
                    {describePermissions(role.permissions)}
                  </p>
                </div>
              )}
            </>
          )}
          <label className="block">
            Reason
            <textarea
              className="input-field"
              required
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className="text-xs text-slate-600">
            Use an operational reason. Leave out personal or medical details.
          </p>
        </fieldset>
        {change.isError && <p role="alert">{change.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={change.isPending} onClick={close}>
            Cancel
          </button>
          <button className={remove ? "btn-danger" : "btn-primary"} disabled={!ready || change.isPending}>
            {change.isPending ? "Saving…" : remove ? "Confirm revocation" : stage ? "Add to invitation" : "Confirm grant"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Responsibilities({ person, back }) {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [editor, edit] = useState(null);
  const [message, setMessage] = useState("");
  const key = ["access-history", user.id, person.id];
  const roles = useQuery({ queryKey: ["access-catalog", user.id], queryFn: accessApi.roles, retry: false });
  const history = useQuery({
    queryKey: [...key, page],
    queryFn: () => accessApi.history(person.id, page),
    retry: false,
    gcTime: 0,
  });
  async function saved() {
    await cache.invalidateQueries({ queryKey: key });
    setPage(1);
    setMessage(editor.remove ? "Responsibility revoked." : "Responsibility granted.");
    edit(null);
  }
  return (
    <section className="settings-box space-y-4">
      <button className="btn-secondary" onClick={back}>
        ← Staff directory
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2>{person.name}</h2>
          <p className="break-all text-xs">{person.id}</p>
        </div>
        <button
          className="btn-primary"
          disabled={!roles.isSuccess || !person.active || !history.isSuccess}
          onClick={() => {
            setMessage("");
            edit({});
          }}
        >
          Grant responsibility
        </button>
      </div>
      <StaffSecurity account={person.id} name={person.name} status={person.status} />
      <SessionControl target={person.id} name={person.name} />
      {!person.active && <p>Inactive profile. You can still revoke existing grants.</p>}
      {message && (
        <p role="status" className="text-teal-800">
          {message}
        </p>
      )}
      <h3 className="font-semibold">Responsibility history</h3>
      <Notice query={roles} />
      <Notice query={history} />
      {history.isSuccess && !history.data.length && <p>No responsibilities on this page.</p>}
      {history.isSuccess &&
        history.data.map((row) => (
          <article className="space-y-2 rounded-2xl border border-slate-200 p-4 text-sm" key={row.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{roleLabel(row.role_code)}</strong>
              <span className={row.revoked_at ? "text-slate-600" : "text-teal-800"}>
                {row.revoked_at ? "Revoked" : "Granted"}
              </span>
            </div>
            <ScopeName row={row} role={roles.data?.find((r) => r.role_code === row.role_code)} />
            <p className="break-words">
              Granted {new Date(row.granted_at).toLocaleString()} · {row.grant_reason}
            </p>
            {row.revoked_at && (
              <p className="break-words">
                Revoked {new Date(row.revoked_at).toLocaleString()} · {row.revoke_reason}
              </p>
            )}
            <details className="text-xs text-slate-600">
              <summary className="cursor-pointer py-2">Administrator IDs</summary>
              <p className="break-all">Granted by {row.granted_by}</p>
              {row.revoked_by && <p className="break-all">Revoked by {row.revoked_by}</p>}
            </details>
            {!row.revoked_at && (
              <button
                className="btn-secondary"
                disabled={!roles.isSuccess}
                onClick={() => {
                  setMessage("");
                  edit({ remove: row });
                }}
              >
                Revoke
              </button>
            )}
          </article>
        ))}
      <div className="flex items-center justify-between gap-2">
        <button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        Page {page}
        <button
          className="btn-secondary"
          disabled={history.data?.length !== 10}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {editor && (
        <Change
          person={person}
          roles={roles.data}
          remove={editor.remove}
          close={() => edit(null)}
          saved={saved}
        />
      )}
    </section>
  );
}

function Invitation({ profile, staff, back }) {
  const {user} = useAuth();
  const roles = useQuery({queryKey:["access-catalog",user.id],queryFn:accessApi.roles,retry:false});
  const [items,setItems] = useState([]);
  const [step,setStep] = useState("");
  const [duplicate,setDuplicate] = useState(false);
  const name = profile.first_name+" "+profile.last_name;
  function add(item) {
    const exists = items.some(g => g.role_code===item.role_code && g.scope_id===item.scope_id);
    setDuplicate(exists);
    if (!exists) setItems([...items,item]);
    setStep("");
  }
  return <section className="settings-box space-y-4">
    <button className="btn-secondary" onClick={back}>← Staff directory</button>
    <h2>{name}</h2><p className="break-all">{profile.email || "Add an email to the profile first."}</p>
    <p>Select each duty before issuing the invitation. Use Principal for a headteacher. Roles take effect together on activation.</p>
    {staff && <p>A current employment record is required.</p>}
    <Notice query={roles}/>
    {duplicate && <p role="alert">That responsibility is already included.</p>}
    {items.map(item => <article className="rounded-xl bg-slate-50 p-3" key={item.role_code+item.scope_id}>
      <strong>{roleLabel(item.role_code)}</strong> · <ScopeName role={roles.data?.find(r=>r.role_code===item.role_code)} row={item}/>
      <p className="break-words">{item.reason}</p>
      <button className="btn-secondary" onClick={()=>setItems(items.filter(g=>g!==item))}>Remove</button>
    </article>)}
    <div className="flex flex-wrap gap-2">
      <button className="btn-secondary" disabled={!roles.isSuccess || items.length>=25} onClick={()=>setStep("edit")}>Add responsibility</button>
      <button className="btn-primary" disabled={!profile.email || (staff && !items.length)} onClick={()=>setStep("share")}>Review invitation</button>
    </div>
    {step==="edit" && <Change person={{name}} roles={roles.data} stage={add} close={()=>setStep("")}/>}
    {step==="share" && <TeacherInvitations staff={staff} teachers={[profile]} responsibilities={items} onClose={back}/>}
  </section>;
}

function StaffSelection({profile,back}) {
  const {user}=useAuth();
  const link=useQuery({queryKey:["staff-account",user.id,profile.id],retry:false,gcTime:0,
    queryFn:()=>accessApi.status(profile.id)});
  if (!link.isSuccess) return <><button className="btn-secondary" onClick={back}>Back</button><Notice query={link}/></>;
  const id=link.data.user_account_id;
  const status = link.data;
  const name = profile.first_name+" "+profile.last_name;
  const eligible = status.employment_id ? status.access_approved : status.teacher_id && !status.has_employment;
  if (id === user.id) return <><button className="btn-secondary" onClick={back}>Back</button><p>Another administrator must review your access.</p></>;
  if (id) return <Responsibilities key={id} person={{name,id,status,
    active:eligible && status.account_active && status.teacher_active !== false}} back={back}/>;
  if (!eligible) return <><button className="btn-secondary" onClick={back}>Back</button>
    <StaffSecurity name={name} status={status}/><p>A current approved appointment is required before inviting this person.</p></>;
  if (profile.teacher_id) return <><button className="btn-secondary" onClick={back}>Back</button><p>Choose this teacher in the Teachers directory to issue a teacher invitation.</p></>;
  return <Invitation profile={profile} staff back={back}/>;
}

export default function StaffAccess() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [person, choose] = useState(null);
  const [hr,setHR] = useState(false);
  const params = { page, limit: 12, ...(search.trim() ? { search: search.trim() } : {}) };
  const teachers = useQuery({
    queryKey: ["access-directory", user.id, hr, params],
    queryFn: () => hr ? listHR("staff",params) : teachingApi.teachers(params),
    retry: false,
    gcTime: 0,
    enabled: !person,
  });
  if (person && hr) return <StaffSelection profile={person} back={()=>choose(null)}/>;
  if (person && !person.id) return <Invitation profile={person.profile} back={()=>choose(null)}/>;
  if (person) return <Responsibilities person={person} back={() => choose(null)} />;
  return (
    <section className="settings-box space-y-4">
      <h2 className="flex items-center gap-2">
        <ShieldCheck size={21} /> Staff responsibilities
      </h2>
      <p>Invite staff or manage existing responsibilities.</p>
      <div className="flex gap-2">{["Teachers","HR directory"].map((label,i)=>
        <button key={label} className={hr===!!i?"btn-primary":"btn-secondary"} onClick={()=>{setHR(!!i);setPage(1);setSearch("");}}>{label}</button>)}</div>
      <label className="block">
        {hr ? "Find staff" : "Find a teacher"}
        <input
          className="input-field"
          type="search"
          placeholder={hr ? "Name, staff code or employee number" : "Name, employee number or email"}
          maxLength={hr ? 100 : 120}
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
      </label>
      <Notice query={teachers} />
      {teachers.isSuccess && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {teachers.data.data.map((t) => {
              const name = [t.first_name, t.last_name].join(" ");
              const self = t.user_account_id === user.id;
              return (
                <button
                  key={t.id}
                  className="flex min-h-20 items-center justify-between gap-2 rounded-2xl border border-slate-200 p-4 text-left hover:bg-teal-50 disabled:opacity-60"
                  disabled={self || (!hr && !t.user_account_id && !t.is_active)}
                  onClick={() => choose(hr ? t : { name, profile:t, id: t.user_account_id, active: t.is_active })}
                >
                  <span className="min-w-0 break-words">
                    <strong>{name}</strong>
                    <span className="block text-sm text-slate-600">
                      {[
                        t.employee_number || t.staff_code,
                        hr ? "Review access" : self
                          ? "Your account"
                          : !t.user_account_id
                            ? "Invite to sign in"
                            : t.is_active
                              ? "Manage access"
                              : "Inactive",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight size={18} />
                </button>
              );
            })}
          </div>
          {!teachers.data.data.length && <p>No matching records.</p>}
          <Pagination page={page} setPage={setPage} meta={teachers.data.meta} />
        </>
      )}
    </section>
  );
}
