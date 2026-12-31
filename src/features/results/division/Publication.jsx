import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ShieldCheck } from "lucide-react";
import Dialog from "../../../components/ui/Dialog";
import Pagination from "../../../components/ui/Pagination";
import { useAuth } from "../../../context/AuthContext";
import { publicationApi as api, publicationPath } from "../../../api/publication.api";
import { Notice } from "../../examinations/templates/TemplateExaminers";

const next = { DRAFT: "submit", REOPENED: "submit", SUBMITTED: "approve", APPROVED: "publish" };
const labels = {
  submit: "Submit for approval",
  approve: "Approve reports",
  publish: "Publish reports",
  reopen: "Reopen review",
};
const help = {
  submit: "Submit this calculation and its report branding for review. Guardians cannot see it yet.",
  approve: "Confirm you have checked the marks, rankings and report layout. Publishing is a separate step.",
  publish:
    "Verified guardians will be able to view and print their linked learners’ reports across this division.",
  reopen:
    "This withdraws portal access for this release. Downloaded copies cannot be recalled. Marks and paper locks stay unchanged.",
};
const states = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  REOPENED: "Reopened",
  STALE: "Out of date",
};
function Panel({ path, scope, version, title }) {
  const cache = useQueryClient();
  const [page, setPage] = useState(1),
    [timeline, toggle] = useState(false),
    [pending, ask] = useState(null),
    [reason, explain] = useState("");
  const q = useQuery({
    queryKey: [...scope, "publication", path, version, page],
    queryFn: ({ signal }) => api.review(path, page, signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  const change = useMutation({
    mutationFn: (body) => api.change(path, body),
    retry: false,
    onSettled: async () => {
      ask(null);
      explain("");
      setPage(1);
      await Promise.all([
        cache.invalidateQueries({ queryKey: scope }),
        cache.invalidateQueries({ queryKey: ["guardian-reports"] }),
      ]);
    },
  });
  const review = q.isSuccess ? q.data?.data : null;
  const action = review && version && version === review.current_version ? next[review.status] : null;
  const last = review?.latest_event;
  const reopen =
    last &&
    ["SUBMITTED", "APPROVED", "PUBLISHED"].includes(last.status) &&
    (last.version === review.current_version || review.current_version === null);
  const busy = q.isFetching || change.isPending;
  function begin(action) {
    change.reset();
    ask({
      action,
      expected_revision: review.revision,
      version: action === "reopen" ? last.version : version,
    });
  }
  const stale =
    pending &&
    (pending.expected_revision !== review?.revision ||
      (pending.action !== "reopen" && pending.action !== action));
  return (
    <section aria-label="Report publication" className="settings-box space-y-3">
      <div className="flex items-center gap-3 flex-wrap justify-between">
        <h2 className="flex gap-2 items-center">
          <ShieldCheck size={20} />
          Report approval
        </h2>
        {review && (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">
            {states[review.status]} · Revision {review.revision}
          </span>
        )}
      </div>
      <Notice query={q} />
      {review && (
        <>
          <ol className="grid grid-cols-3 gap-1 text-center text-xs font-semibold">
            {["SUBMITTED", "APPROVED", "PUBLISHED"].map((stage, i) => (
              <li
                key={stage}
                className={
                  "rounded-lg p-2 " +
                  (i <= ["SUBMITTED", "APPROVED", "PUBLISHED"].indexOf(review.status)
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 text-slate-600")
                }
              >
                {states[stage]}
              </li>
            ))}
          </ol>
          <p className="text-sm">
            {review.status === "STALE"
              ? "Calculate current results before submitting for review."
              : version !== review.current_version
                ? "Refresh results to review the latest version."
                : review.status === "PUBLISHED"
                  ? "Verified guardians can access these reports."
                  : "Reports are private until published."}
          </p>
          <div className="flex flex-wrap gap-2">
            {action && (
              <button className="btn-primary" disabled={busy} onClick={() => begin(action)}>
                {labels[action]}
              </button>
            )}
            {reopen && (
              <button className="btn-secondary" disabled={busy} onClick={() => begin("reopen")}>
                Reopen review
              </button>
            )}
            <button
              className="btn-secondary inline-flex items-center gap-2"
              aria-expanded={timeline}
              onClick={() => toggle(!timeline)}
            >
              Approval history <ChevronDown size={16} />
            </button>
          </div>
          {timeline && (
            <>
              {!review.history.length && <p>No approval events yet.</p>}
              <ol className="space-y-2 border-l-2 border-teal-600 pl-3">
                {review.history.map((e) => (
                  <li className="rounded-lg bg-slate-50 p-3 text-sm" key={e.id}>
                    <strong>
                      {states[e.status]} · Result v{e.version}
                    </strong>
                    <p>
                      {new Date(e.occurred_at).toLocaleString()} · Revision {e.revision}
                    </p>
                    {e.reason && <p>{e.reason}</p>}
                    <details>
                      <summary>Administrator ID</summary>
                      <span className="break-all">{e.actor_id}</span>
                    </details>
                  </li>
                ))}
              </ol>
              <Pagination meta={q.data.meta} page={page} setPage={setPage} />
            </>
          )}
        </>
      )}
      {change.isError && <p role="alert">{change.error.message} Review the latest status before retrying.</p>}
      {pending && (
        <Dialog
          title={labels[pending.action]}
          description={title + " · Result v" + pending.version}
          busy={change.isPending}
          onClose={() => {
            ask(null);
            explain("");
          }}
        >
          <p>{help[pending.action]}</p>
          {pending.action === "reopen" && (
            <label className="block">
              Reason for reopening
              <textarea
                className="input-field"
                maxLength={500}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
          )}
          {stale && <p role="alert">The review changed. Close and check the latest version.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className="btn-secondary"
              disabled={change.isPending}
              onClick={() => {
                ask(null);
                explain("");
              }}
            >
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={busy || stale || (pending.action === "reopen" && !reason.trim())}
              onClick={() =>
                change.mutate(pending.action === "reopen" ? { ...pending, reason: reason.trim() } : pending)
              }
            >
              Confirm {pending.action}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
export default function Publication(props) {
  const { role, roles } = useAuth();
  if (!(roles?.length ? roles : [role]).some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  const path = publicationPath(props);
  return <Panel key={path} path={path} {...props} />;
}
