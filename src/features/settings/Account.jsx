import InstallApp from "../../pwa/InstallApp";
import SessionControl from "./SessionControl";
import { describePermissions, roleLabel, canReview } from "./accessRules";
import { Link } from "react-router-dom";
import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ChangePasswordModal } from "../../components/ui/ChangePasswordModal";
import { useSchoolName } from "../../schoolConfig";

export default function Account() {
  const schoolName = useSchoolName();
  const { access, accessQuery, user, roles, role, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { preferences, changePreference, storageError } = useOutletContext();
  return (
    <div className="settings-home space-y-5">
      <header className="settings-banner">
        <p>{schoolName}</p>
        <h1>Account security</h1>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="settings-box space-y-3">
          <h2>{user.display_name || user.email}</h2>
          <p>{user.email}</p>
          <div className="flex flex-wrap gap-2">
            {[...new Set([role, ...(roles || [])].filter(Boolean))].map((r) => (
              <span className="rounded-full bg-teal-50 px-3 py-1 font-semibold text-teal-800" key={r}>
                {r.replaceAll("_", " ")}
              </span>
            ))}
          </div>
          {accessQuery && (
            <button className="btn-secondary" disabled={accessQuery.isFetching} onClick={() => accessQuery.refetch()}>
              {accessQuery.isFetching ? "Checking access…" : "Reload responsibilities"}
            </button>
          )}
          {access?.grants?.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold">My responsibilities</h3>
              {access.grants.filter(g => !g.revoked_at).map((g) => (
                <div className="rounded-xl bg-slate-50 p-3 text-sm" key={g.id}>
                  <strong>{roleLabel(g.role_code)}</strong>
                  <p className="break-all">{g.scope_id || "Whole school"}</p>
                  <p>
                    {describePermissions(g.permissions)}
                  </p>
                </div>
              ))}
              {canReview(access) && (
                <Link className="btn-secondary" to="/readiness">
                  Exam readiness
                </Link>
              )}
            </div>
          )}
          <button className="btn-primary" onClick={() => setOpen(true)}>
            Change password
          </button>
          <hr className="border-slate-200" />
          <p>Sign out on this browser when you finish using a shared device.</p>
          <button
            className="btn-secondary"
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
          >
            Sign out
          </button>
          <div><SessionControl /></div>
        </section>
        <section className="settings-box space-y-3">
          <h2>Display preferences</h2>
          <p>These settings apply to the portal on this browser, including other accounts using it.</p>
          {Object.entries({
            large: "Larger text",
            motion: "Reduce movement",
            contrast: "Stronger borders",
          }).map(([key, title]) => (
            <label
              key={key}
              className="flex min-h-12 items-center justify-between rounded-xl bg-slate-50 px-3 font-medium"
            >
              {title}
              <input
                className="size-5 accent-teal-700"
                type="checkbox"
                checked={!!preferences[key]}
                onChange={(e) => changePreference(key, e.target.checked)}
              />
            </label>
          ))}
          {storageError && <p role="alert">Preferences apply until this page is reloaded.</p>}
          <InstallApp />
        </section>
      </div>
      {open && <ChangePasswordModal isOpen onClose={() => setOpen(false)} />}
    </div>
  );
}
