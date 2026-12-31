import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { deliveryStatus } from "../../api/guardianInvitations";
import { temporary, waitLabel } from "../../api/retry";
import { useCountdown } from "../../hooks/useCountdown";
import { invitationLink, whatsappLink } from "../teaching/invitationLinks";
import { dateTime } from "./financeFormat";

export default function GuardianDelivery({
  links,
  remove,
  done,
  busy,
  local,
  interrupted,
  state,
  refreshedAt,
  discard,
}) {
  const [progress, mark] = useState({});
  const [notice, tell] = useState("");
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [verified, setVerified] = useState(null);
  const [failure, setFailure] = useState(null);
  const [revealed, reveal] = useState(null);
  const [checkingAction, setCheckingAction] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const timeout = setTimeout(() => reveal(null), 30000);
    return () => clearTimeout(timeout);
  }, [revealed]);
  const wait = useCountdown(failure?.retryAt);
  const generation = useRef(0);
  const { phase, revision } = state;
  // Only the original issuance holds secrets. Status may remove a link, never
  // update its version. A newer check or leaving the page cancels pending actions.
  const check = useCallback(
    async (action) => {
      const request = ++generation.current;
      // Keep the list in place during a tap so mobile users retain their scroll position.
      if (action) setCheckingAction(true);
      else setVerified(null);
      reveal(null);
      const ids = links.map((link) => link.guardian_id);
      let current;
      try {
        current = await deliveryStatus(ids);
      } catch (error) {
        if (generation.current !== request) return;
        setCheckingAction(false);
        if (!temporary(error)) {
          discard(ids, "Invitation access unavailable. Private links cleared.");
        } else {
          setFailure({ retryAt: error.retryAt });
        }
        return;
      }
      if (generation.current !== request || document.hidden) return;
      setCheckingAction(false);
      setFailure(null);
      const rows = new Map(current.rows.map((row) => [row.guardian_id, row]));
      const stale = links.filter((link) => {
        const row = rows.get(link.guardian_id);
        return (
          current.phase !== phase ||
          current.revision !== revision ||
          !current.calendar_confirmed ||
          !row.shareable ||
          row.invitation_version !== link.invitation_version ||
          Date.parse(row.expires_at) <= Date.now() ||
          Date.parse(link.expires_at) <= Date.now()
        );
      });
      if (stale.length) {
        discard(
          stale.map((link) => link.guardian_id),
          "Expired or changed invitations removed. Review the remaining selection.",
        );
        return;
      }
      setVerified(links);
      if (action) await action();
    },
    [links, phase, revision, discard],
  );
  useLayoutEffect(() => {
    function invalidate() {
      generation.current++;
    }
    function synchronize() {
      generation.current++;
      setVerified(null);
      reveal(null);
      if (!interrupted && !document.hidden && !failure) void check();
    }
    synchronize();
    document.addEventListener("visibilitychange", synchronize);
    window.addEventListener("focus", synchronize);
    window.addEventListener("online", synchronize);
    return () => {
      invalidate();
      document.removeEventListener("visibilitychange", synchronize);
      window.removeEventListener("focus", synchronize);
      window.removeEventListener("online", synchronize);
    };
  }, [check, interrupted, refreshedAt, failure]);
  if (interrupted) return null;
  if (failure)
    return (
      <div className="space-y-3">
        <p role="alert">Cannot verify these invitations. Links and codes are hidden until you reconnect.</p>
        <button className="btn-primary min-h-11" disabled={wait > 0} onClick={() => setFailure(null)}>
          {wait ? "Retry in " + waitLabel(wait) : "Retry verification"}
        </button>
        <button className="btn-secondary min-h-11" onClick={done}>
          Discard links
        </button>
      </div>
    );
  if (verified !== links) return <p role="status">Checking invitations…</p>;
  const count = links.filter((item) => progress[item.guardian_id]).length;
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-amber-50 p-3 text-amber-950">
        Use one verified private chat per person. Give the code in person or on a separate verified call.
        Closing this page clears the links and codes from view.
      </p>
      {local && (
        <p>
          Local testing only. These links open on this computer. Use the school's public HTTPS site for
          phones.
        </p>
      )}
      <p role="status">
        {count} of {links.length} with sharing activity. Confirm delivery separately.{" "}
        {checkingAction ? "Checking invitation…" : notice}
      </p>
      {links.map((item) => {
        const id = item.guardian_id;
        const expired = Date.parse(item.expires_at) <= now;
        const record = (action) => mark((prev) => ({ ...prev, [id]: { ...prev[id], [action]: true } }));
        return (
          <article key={id} className="rounded-2xl border border-slate-200 p-4 space-y-3 wrap-anywhere">
            <strong>{item.name}</strong>
            <p>
              {item.email} ·{" "}
              {item.whatsapp_number || "No confirmed phone format. Copy the link for private delivery."}
            </p>
            {expired ? (
              <p>Expired. Prepare a fresh invitation.</p>
            ) : (
              <>
                <p>Expires {dateTime(item.expires_at)} (Nairobi) </p>
                <p className="flex flex-wrap gap-2 text-sm font-semibold">
                  {progress[id]?.attempted && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">
                      WhatsApp sharing attempted
                    </span>
                  )}
                  {progress[id]?.copied && (
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-900">Link copied</span>
                  )}
                </p>
                <button
                  className="min-h-11 font-medium"
                  disabled={busy || checkingAction}
                  aria-expanded={revealed === id}
                  onClick={() => (revealed === id ? reveal(null) : check(() => reveal(id)))}
                >
                  {revealed === id ? "Hide code" : "Show separate code"}
                </button>
                {revealed === id && <code className="block text-lg tracking-widest">{item.code}</code>}
                <div className="flex flex-wrap gap-2">
                  {item.whatsapp_number && (
                    <button
                      className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white"
                      disabled={busy || checkingAction}
                      onClick={() =>
                        check(() => {
                          record("attempted");
                          try {
                            window.open(whatsappLink(item), "_blank", "noopener,noreferrer");
                            tell("If WhatsApp didn’t open, copy the link and share privately.");
                          } catch {
                            tell("WhatsApp unavailable. Copy the link and share privately.");
                          }
                        })
                      }
                    >
                      Share via WhatsApp
                    </button>
                  )}
                  <button
                    className="btn-secondary"
                    disabled={busy || checkingAction}
                    onClick={() =>
                      check(async () => {
                        try {
                          await navigator.clipboard.writeText(invitationLink(item));
                          record("copied");
                          tell("Link copied. Clear your clipboard after sharing.");
                        } catch {
                          tell("Copy failed. Check clipboard permissions.");
                        }
                      })
                    }
                  >
                    Copy link
                  </button>
                </div>
              </>
            )}
            <button
              className="min-h-11 text-red-800 underline"
              disabled={busy || checkingAction}
              onClick={() => remove(id, item.invitation_version)}
            >
              Revoke invitation
            </button>
          </article>
        );
      })}
      <button className="btn-primary w-full" disabled={busy || checkingAction} onClick={done}>
        Done and hide links
      </button>
    </div>
  );
}
