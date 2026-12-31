import { useCountdown } from "../../hooks/useCountdown";
import { waitLabel } from "../../api/retry";

export default function FamilyStatus({ query, item }) {
  const wait = useCountdown(query.error?.retryAt);
  if (query.isPending)
    return (
      <p className="p-5 text-slate-600" role="status">
        Loading {item}…
      </p>
    );
  return (
    <div
      className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
      role="alert"
    >
      <p>
        {query.error?.status === 403
          ? "Access has changed. Check with the school if this looks wrong."
          : "We couldn’t load " + item + "."}
      </p>
      <button className="btn-secondary" disabled={!!wait || query.isFetching} onClick={() => query.refetch()}>
        {wait ? "Retry in " + waitLabel(wait) : "Try again"}
      </button>
    </div>
  );
}
