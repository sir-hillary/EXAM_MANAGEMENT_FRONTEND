import { useMutation, useQueryClient } from "@tanstack/react-query";
import Dialog from "../../components/ui/Dialog";
import client from "../../api/client";
import { fullName, guardianName, learnerName, titles, isFamily } from "./accessLabels";

export default function AccessDialog({ kind, target, close, done }) {
  const { row, action } = target;
  const family = isFamily(kind);
  const linking = ["link", "relink"].includes(action);
  const cache = useQueryClient();
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (body) =>
      client.post(
        "/identity/" + kind + "/" + encodeURIComponent(row.id) + (family ? "/" : "/account/") + action,
        body,
      ),
    onSuccess: async () => {
      await Promise.all(
        ["identity", "school", "dashboard", "attendance"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
      done();
    },
  });
  const impact = family
    ? {
        verify: "This gives the guardian access to the linked learner’s permitted records.",
        reject: "This rejects the pending relationship request.",
        revoke: "This removes the guardian’s access through this relationship. Consent and primary payer responsibility for this learner end with it.",
      }
    : {
        link: "This links and activates the selected login.",
        relink: "This activates the replacement login and disables the previous login.",
        revoke: "This removes the learner’s account link and disables that login.",
        activate: "This enables sign-in for the linked account.",
        deactivate: "This disables sign-in for the linked account.",
      };
  return (
    <Dialog title={titles[action]} onClose={close} busy={mutation.isPending}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const reason = data.get("reason").trim();
          if (!reason || mutation.isPending) return;
          mutation.mutate({ reason, ...(linking ? { account_id: data.get("account").trim() } : {}) });
        }}
      >
        <div className="rounded-xl bg-slate-50 p-3 break-words">
          <strong>{family ? guardianName(row) + " · " + learnerName(row) : fullName(row)}</strong>
          <p>{family ? row.relationship_type : row.admission_number || row.email}</p>
          {row.account_email && <p>Current login · {row.account_email}</p>}
        </div>
        <p>
          {impact[action]}{" "}
          {kind === "guardians" &&
            "The guardian profile will also be " + (action === "deactivate" ? "deactivated." : "activated.")}
        </p>
        {kind === "guardians" && action === "relink" && (
          <p className="rounded-xl bg-amber-50 p-3 text-amber-950">
            Existing consent ends for all linked children and applications. The replacement login must give fresh consent.
          </p>
        )}
        {kind === "guardians" && action === "deactivate" && (
          <p>Primary payer roles will be released. Reactivation does not restore those roles.</p>
        )}
        {linking && (
          <label className="block">
            Existing account ID
            <input
              className="input-field"
              required
              name="account"
              autoComplete="off"
              pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
              placeholder="Account UUID"
            />
            <span className="text-xs text-slate-600">
              Verify the account belongs to this person before linking.
            </span>
          </label>
        )}
        <label className="block">
          Reason
          <textarea
            required
            rows={3}
            name="reason"
            maxLength={500}
            className="input-field"
            onChange={(e) => e.target.setCustomValidity(e.target.value.trim() ? "" : "Enter a reason.")}
          />
        </label>
        {mutation.error && <p role="alert">{mutation.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={mutation.isPending} className="btn-secondary" onClick={close}>
            Cancel
          </button>
          <button
            className={["revoke", "reject", "deactivate"].includes(action) ? "btn-danger" : "btn-primary"}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? "Saving…" : "Confirm " + titles[action].toLowerCase()}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
