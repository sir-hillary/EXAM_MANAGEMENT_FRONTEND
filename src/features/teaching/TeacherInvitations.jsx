import { invitationLink, whatsappLink } from "./invitationLinks";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Dialog } from "../academic/AcademicCommon";
import client from "../../api/client";

const path = "/auth/teacher-invitations";
const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

export function TeacherInvitations({ teachers, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [links, setLinks] = useState(null);
  const [opened, setOpened] = useState([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  async function run(task) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e.message || "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  function prepare() {
    return run(async () => {
      const response = await client.post(path, { teacher_ids: teachers.map((t) => t.id) });
      setLinks(response.data.data);
    });
  }
  function revoke(id) {
    return run(async () => {
      await client.delete(path + "/" + id);
      setLinks((current) => current?.filter((item) => item.teacher_id !== id) ?? null);
      setError("Invitation revoked.");
    });
  }
  return (
    <Dialog title="Teacher sign-in links" onClose={onClose} busy={busy}>
      <div className="space-y-4 text-sm text-slate-700">
        <p>
          New teachers set a password using a one-time link and a separate code. Linked teachers receive the
          sign-in page. Preparing new links replaces outstanding invitations.
        </p>
        <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
          {local
            ? "Local testing only. Open these links on this computer. For teachers on other devices, use your school’s public HTTPS site. "
            : ""}
          Share with one verified teacher per private chat. Give the code in person or by a separate verified
          call. Closing this window hides the codes.
        </p>
        {error && <p role="status">{error}</p>}
        {!links ? (
          <>
            <ul className="divide-y">
              {teachers.map((t) => (
                <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={t.id}>
                  <span>
                    {t.first_name} {t.last_name} · {t.employee_number || t.email}
                  </span>
                  {t.user_account_id ? (
                    "Sign-in only"
                  ) : (
                    <button disabled={busy} type="button" className="underline" onClick={() => revoke(t.id)}>
                      Revoke pending link
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button
              className="btn-primary"
              disabled={busy || (!local && location.protocol !== "https:")}
              onClick={prepare}
            >
              Prepare {teachers.length} private {teachers.length === 1 ? "link" : "links"}
            </button>
          </>
        ) : (
          <>
            <p>
              Opened or copied {opened.length} of {links.length}. Confirm delivery in WhatsApp.
            </p>
            {links.map((item) => {
              const id = item.teacher_id;
              const expired = item.expires_at && Date.parse(item.expires_at) <= now;
              function mark() {
                setOpened((prev) => (prev.includes(id) ? prev : [...prev, id]));
              }
              return (
                <article className="space-y-3 rounded-xl border p-3" key={id}>
                  <strong>
                    {item.name} · {teachers.find((t) => t.id === id)?.employee_number}
                  </strong>
                  <p>{item.whatsapp_number || "Choose a private chat manually"}</p>
                  {expired ? (
                    <p>Expired. Prepare a new link.</p>
                  ) : (
                    <>
                      {item.kind === "activate" && (
                        <details>
                          <summary className="cursor-pointer">
                            Show separate code · expires {new Date(item.expires_at).toLocaleTimeString()}
                          </summary>
                          <code className="text-lg tracking-widest">{item.code}</code>
                        </details>
                      )}
                      <div className="flex flex-wrap gap-3 items-center">
                        <a
                          className="rounded-lg bg-emerald-700 px-3 py-2 font-semibold text-white"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={whatsappLink(item)}
                          onClick={mark}
                        >
                          Share via WhatsApp
                        </a>
                        <button
                          className="btn-secondary"
                          onClick={() =>
                            run(async () => {
                              await navigator.clipboard.writeText(invitationLink(item));
                              mark();
                              setError("Link copied for " + item.name);
                            })
                          }
                        >
                          Copy link
                        </button>
                        {item.kind === "activate" && (
                          <button disabled={busy} onClick={() => revoke(id)}>
                            Revoke
                          </button>
                        )}
                        {opened.includes(id) && <span>Opened or copied</span>}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </>
        )}
        <button disabled={busy} className="btn-secondary" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

export function ActivateTeacher() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  async function submit(e) {
    e.preventDefault();
    const { email, code, password } = Object.fromEntries(new FormData(e.currentTarget));
    if (new TextEncoder().encode(password).length > 72) {
      setError("Use at most 72 bytes for your password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await client.post(path + "/accept", { token, email, code, password });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
      <section className="w-full max-w-md space-y-4 rounded-2xl border bg-white p-7 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Activate teacher account</h1>
        {done ? (
          <p role="status">Account activated. Sign in with your school email and new password.</p>
        ) : !/^[\w-]{43}$/.test(token) ? (
          <p>Open the complete invitation link from your school administrator.</p>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <p>Enter your profile email and the separate eight-digit code from your administrator.</p>
            <label className="block">
              School email
              <input required className="input-field" name="email" type="email" autoComplete="email" />
            </label>
            <label className="block">
              Activation code
              <input
                required
                className="input-field"
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{8}"
              />
            </label>
            <label className="block">
              New password
              <input
                required
                className="input-field"
                name="password"
                type="password"
                minLength={12}
                pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,}"
                autoComplete="new-password"
              />
            </label>
            <p className="text-sm">
              Use at least 12 characters with uppercase and lowercase letters and a number.
            </p>
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <button className="btn-primary" disabled={busy}>
              Activate account
            </button>
          </form>
        )}
        <Link className="block text-blue-800 underline" to="/login">
          Go to sign in
        </Link>
      </section>
    </main>
  );
}
