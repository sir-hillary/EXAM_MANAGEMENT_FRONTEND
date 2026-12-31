import { useState } from "react";
import Dialog from "../../components/ui/Dialog";

function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .map(([k, v]) => [k, clean(v)])
        .filter(([, v]) => v !== "" && v != null),
    );
  return typeof value === "string" ? value.trim() : value;
}

export default function ConfigurationForm({
  title,
  close,
  mutation,
  children,
  data,
  canReset = false,
  invalid = false,
  submitLabel = "Save changes",
  reload,
}) {
  const [reason, setReason] = useState("");
  const [reset, setReset] = useState(false);
  const { error, isPending } = mutation;
  const stale = error?.status === 409;
  return (
    <Dialog
      title={title}
      onClose={close}
      busy={isPending}
      headerAction={
        <button disabled={isPending} onClick={close} className="p-2 text-teal-800">
          Cancel
        </button>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalid && reason.trim() && !isPending && !stale)
            mutation.mutate({ reason: reason.trim(), value: reset ? null : clean(data) });
        }}
      >
        <fieldset disabled={isPending} className="min-w-0 space-y-4 text-sm">
          {canReset && (
            <label className="flex items-center gap-2 text-red-800">
              <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} />
              Reset this section to system defaults
            </label>
          )}
          {reset ? <p>Saving will remove all saved settings in this section.</p> : children}
          <label className="block font-medium">
            Reason for change
            <textarea
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-base"
              placeholder="Recorded in history. Avoid personal details."
            />
          </label>
          {error && (
            <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
              {error.message}
              {error.fields?.map(({ field, message }, i) => (
                <p key={i}>
                  {field} · {message}
                </p>
              ))}
              {stale && (
                <button type="button" className="block min-h-11 underline" onClick={reload}>
                  Discard draft and reload latest
                </button>
              )}
            </div>
          )}
          <button
            disabled={invalid || !reason.trim() || stale || isPending}
            className="min-h-11 w-full rounded-xl bg-teal-800 px-4 font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Saving…" : reset ? "Confirm reset" : submitLabel}
          </button>
        </fieldset>
      </form>
    </Dialog>
  );
}
