import { useCallback, useRef, useState, useLayoutEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import {
  configureRollout,
  deliveryStatus,
  issueGuardians,
  previewGuardians,
  revokeGuardian,
  rolloutStatus,
} from "../../api/guardianInvitations";
import { money } from "./financeFormat";
import { temporary, waitLabel } from "../../api/retry";
import { useCountdown } from "../../hooks/useCountdown";
import { Panel, Field, Check } from "./Common";
import GuardianDelivery from "./GuardianDelivery";

const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const secure = local || location.protocol === "https:";
const reasons = {
  INACTIVE_OR_MISSING: "Check the guardian profile status.",
  ALREADY_LINKED: "An account is already linked.",
  EMAIL_REQUIRED: "Add a valid email in Guardian contacts.",
  ACCOUNT_EXISTS: "Email in use. Review the existing account.",
  NO_ACTIVE_VERIFIED_LEARNER: "Verify a relationship with an active learner first.",
};

function Phase({ state, change, busy }) {
  const [termId, set] = useState(state.term_id || "");
  const term = state.active_terms.find((t) => t.id === termId);
  const widen = state.phase === "PILOT" && state.calendar_confirmed && termId === state.term_id;
  return (
    <Panel
      title="Parent rollout"
      action={
        <span className="rounded-full bg-teal-100 text-teal-900 px-3 py-1 font-bold">{state.phase}</span>
      }
    >
      <dl className="grid grid-cols-3 gap-2">
        {Object.entries({
          Linked: state.counts.linked,
          Pending: state.counts.pending,
          "Missing email": state.counts.missing_email,
        }).map(([name, value]) => (
          <div key={name} className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs">{name}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p>
        Start with up to 5 guardians per pilot batch. Once families have checked their access, open
        invitations for up to 25 per batch.
      </p>
      {state.phase !== "PAUSED" && !state.calendar_confirmed && (
        <p role="alert">The calendar changed. Confirm the active dates again before inviting families.</p>
      )}
      {!state.active_terms.length ? (
        <p>Activate an academic year and term in Academic management first.</p>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (term)
              change({
                phase: widen ? "OPEN" : "PILOT",
                term_id: term.id,
                starts_on: term.starts_on,
                ends_on: term.ends_on,
                dates_verified: true,
              });
          }}
        >
          <Field
            label="Active term"
            options={state.active_terms.map((t) => ({
              id: t.id,
              name: t.name + " · " + t.starts_on + " – " + t.ends_on,
            }))}
            disabled={busy}
            value={termId}
            onChange={(e) => set(e.target.value)}
          />
          {term && !(state.phase === "OPEN" && state.calendar_confirmed && termId === state.term_id) && (
            <>
              <Check
                key={[term.id, term.starts_on, term.ends_on].join(":")}
                required
                label="I verified the term dates with the school calendar."
              />
              <button className="btn-primary" disabled={busy}>
                {widen ? "Open wider rollout" : "Start pilot"}
              </button>
            </>
          )}
        </form>
      )}
      <p className="text-amber-900">
        Changing phase or term cancels every unused invitation. Existing logins stay active.
      </p>
      {state.phase !== "PAUSED" && (
        <button className="btn-secondary" disabled={busy} onClick={() => change({ phase: "PAUSED" })}>
          Pause invitations
        </button>
      )}
    </Panel>
  );
}

function Review({ review, contacts, edit, issue, busy }) {
  const { report, ready } = review;
  return (
    <div className="space-y-4">
      <p>
        {report.term.name} · {report.term.starts_on} – {report.term.ends_on}
      </p>
      <p>
        Review all invoices and opening positions separately. An outstanding amount does not prevent
        activation.
      </p>
      {report.rows.map((r) => {
        const c = contacts.find((p) => p.id === r.guardian_id);
        return (
          <article key={c.id} className="rounded-xl border border-slate-200 p-3 space-y-2 wrap-anywhere">
            <strong>{r.name || c.first_name}</strong>
            <p>
              {c.email} · {c.phone}
            </p>
            {r.replaces_invitation && (
              <p className="text-amber-900">Issuing a new link replaces the previous invitation.</p>
            )}
            {r.blocker ? (
              <p className="text-red-800">{reasons[r.blocker] || "Review this contact."}</p>
            ) : (
              r.learners.map((l) => (
                <div key={l.id} className="rounded-xl bg-slate-50 p-3">
                  <strong>
                    {l.admission_number} · {l.active ? "Active" : "Inactive"}
                  </strong>
                  <p>
                    Invoice balance ({l.invoices}) · {money(l.invoice_due)}
                  </p>
                  <p>
                    {l.entry_id
                      ? "Opening " + l.balance_type + " · " + money(l.remaining)
                      : "No opening entry recorded"}
                  </p>
                </div>
              ))
            )}
          </article>
        );
      })}
      <button className="btn-secondary" disabled={busy} onClick={edit}>
        Edit selection
      </button>
      {!ready ? (
        <p role="alert">Resolve the flagged profiles before issuing this batch.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            issue();
          }}
          className="space-y-2"
        >
          <Check required label="I verified each guardian’s identity, email and delivery contact." />
          <Check required label="I reconciled invoice balances and opening positions with school records." />
          <Check required label="I authorize one private invitation per selected guardian." />
          <button className="btn-primary w-full" disabled={busy || !secure}>
            Issue private invitations
          </button>
        </form>
      )}
    </div>
  );
}

function Workspace({ state, picker: Picker, refresh, back, interrupted, checking, retryAt, refreshedAt }) {
  const [contacts, set] = useState([]);
  const [review, show] = useState(null);
  const [links, deliver] = useState([]);
  const [message, tell] = useState("");
  const [working, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const wait = useCountdown(Math.max(deadline, retryAt || 0));
  const busy = working || wait > 0 || interrupted;
  const running = useRef(false);
  const enabled = state.calendar_confirmed && state.phase !== "PAUSED";
  const limit = state.phase === "PILOT" ? 5 : 25;
  function reset() {
    show(null);
    deliver([]);
    set([]);
    tell("");
  }
  async function run(task) {
    if (running.current || busy) return;
    running.current = true;
    setBusy(true);
    tell("");
    try {
      await task();
    } catch (e) {
      if (e.status === 401 || e.status === 403) reset();
      if (e.retryAt) setDeadline(e.retryAt);
      tell(e.message || "Unable to complete request.");
      if (e.status === 409) {
        show(null);
        await refresh();
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function change(input) {
    if (!window.confirm("Change rollout and revoke every pending guardian invitation?")) return;
    run(async () => {
      await configureRollout({ ...input, expected_revision: state.revision });
      reset();
      await refresh();
    });
  }
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const discard = useCallback((ids, message) => {
    deliver((items) => items.filter((i) => !ids.includes(i.guardian_id)));
    tell(message);
  }, []);
  function remove(id, originalVersion) {
    run(async () => {
      let version = originalVersion;
      if (!version) {
        const status = await deliveryStatus([id]);
        if (!mounted.current) return;
        if (
          status.revision !== state.revision ||
          !status.calendar_confirmed ||
          status.phase !== state.phase
        ) {
          await refresh();
          return;
        }
        version = status.rows[0].invitation_version;
        if (!version) return tell("No pending invitation for this guardian.");
      }
      if (!window.confirm("Revoke this guardian’s pending link?")) return;
      try {
        await revokeGuardian(id, version);
      } catch (error) {
        if (error.status === 409) {
          discard([id], "Invitation changed. Review the current invitation before revoking again.");
          await refresh();
          return;
        }
        if (temporary(error) && error.status !== 429) {
          // The server may already have revoked this link. Never offer it again.
          deliver((items) => items.filter((i) => i.guardian_id !== id));
          throw new Error("Revocation unconfirmed. Select the guardian and revoke again before reissuing.", {
            cause: error,
          });
        }
        throw error;
      }
      deliver((items) => items.filter((i) => i.guardian_id !== id));
      set((items) => items.filter((i) => i.id !== id));
      tell("Pending invitation cleared.");
      await refresh();
    });
  }
  function issue() {
    run(async () => {
      try {
        const issued = await issueGuardians(review, contacts);
        deliver(issued);
        show(null);
        set([]);
      } catch (e) {
        show(null);
        if (temporary(e) && e.status !== 429)
          throw Error(
            "Issuance could not be confirmed. Revoke any pending links before preparing a new batch.",
            { cause: e },
          );
        throw e;
      }
      await refresh();
    });
  }
  const leave = () => {
    if (
      !links.length ||
      window.confirm("Leave and clear the private links and codes? This will not revoke them.")
    )
      back();
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-secondary" disabled={working} onClick={leave}>
          Back to guardian contacts
        </button>
        <button
          className="btn-secondary min-h-11"
          disabled={working || checking || wait > 0}
          onClick={() => {
            show(null);
            refresh({ cancelRefetch: false });
          }}
        >
          {wait ? "Retry in " + waitLabel(wait) : checking ? "Checking status…" : "Refresh status"}
        </button>
      </div>
      {interrupted && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-950">
          Rollout status unavailable.{" "}
          {links.length > 0 && "Your invitations are hidden in this tab and still expire on time. "}
          Keep this page open and refresh status when connected. Refreshing does not issue invitations.
        </p>
      )}
      {!interrupted && wait > 0 && <p role="status">Please wait before trying again.</p>}
      {!secure && <p role="alert">Use HTTPS to issue invitations.</p>}
      {!interrupted && !links.length && !review && <Phase state={state} busy={busy} change={change} />}
      {enabled && (!interrupted || links.length > 0) && (
        <Panel title={links.length ? "Private invitations" : review ? "Verify families" : "Select guardians"}>
          {links.length ? (
            <GuardianDelivery
              interrupted={interrupted || checking || working}
              refreshedAt={refreshedAt}
              state={state}
              discard={discard}
              links={links}
              remove={remove}
              busy={busy}
              done={reset}
              local={local}
            />
          ) : review ? (
            <Review
              review={review}
              contacts={contacts}
              busy={busy}
              issue={issue}
              edit={() => {
                show(null);
                tell("");
              }}
            />
          ) : (
            <fieldset disabled={busy} className="space-y-3">
              <Picker
                selectionOnly
                choose={(c) => {
                  tell("");
                  if (contacts.some((p) => p.id === c.id)) return tell("Already selected.");
                  if (contacts.length >= limit) return tell("Batch limit reached.");
                  set([...contacts, c]);
                }}
              />
              <strong className="block">
                {contacts.length} of {limit} selected
              </strong>
              {contacts.map((c) => (
                <article key={c.id} className="rounded-xl border p-3 wrap-anywhere">
                  <strong>
                    {c.first_name} {c.last_name}
                  </strong>
                  <p>
                    {c.email || "Missing email"} · {c.phone}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      className="min-h-11 text-teal-800 underline"
                      onClick={() => set(contacts.filter((g) => g.id !== c.id))}
                    >
                      Remove
                    </button>
                    <button className="min-h-11 text-red-800 underline" onClick={() => remove(c.id)}>
                      Revoke pending link
                    </button>
                  </div>
                </article>
              ))}
              <button
                className="btn-primary w-full"
                disabled={!contacts.length || !secure}
                onClick={() => run(async () => show(await previewGuardians(contacts, state)))}
              >
                Review selected families
              </button>
            </fieldset>
          )}
        </Panel>
      )}
      {working && <p role="status">Working…</p>}
      {message && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-950" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

export default function GuardianRollout({ picker, back }) {
  const { user } = useAuth();
  const status = useQuery({
    queryKey: ["guardian-rollout", user?.id],
    queryFn: rolloutStatus,
    retry: false,
    gcTime: 0,
    networkMode: "always",
    refetchOnWindowFocus: (query) => !query.state.error,
    refetchOnReconnect: false,
  });
  const state = status.data;
  const wait = useCountdown(status.error?.retryAt);
  // Preserve a mounted workspace only for transient status failures. An access
  // denial, changed rollout or route unmount must discard the one-time secrets.
  if (!state || (status.isError && !temporary(status.error))) {
    return (
      <div className="space-y-3">
        <button className="btn-secondary" onClick={back}>
          Back to guardian contacts
        </button>
        {status.isError ? (
          <>
            <p role="alert">{status.error.message || "Unable to check rollout status."}</p>
            <button
              className="btn-primary"
              disabled={status.isFetching || wait > 0}
              onClick={() => status.refetch()}
            >
              {wait ? "Retry in " + waitLabel(wait) : "Retry"}
            </button>
          </>
        ) : (
          <p role="status">Checking rollout…</p>
        )}
      </div>
    );
  }
  return (
    <Workspace
      key={[user?.id, state.phase, state.revision, state.calendar_confirmed].join(":")}
      state={state}
      refreshedAt={status.dataUpdatedAt}
      picker={picker}
      refresh={status.refetch}
      back={back}
      interrupted={status.isError}
      checking={status.isFetching}
      retryAt={status.error?.retryAt}
    />
  );
}
