import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import Dialog from "../../components/ui/Dialog";
import { useAuth } from "../../context/AuthContext";
import { publicationApi as api } from "../../api/publication.api";
import { Notice } from "../examinations/templates/TemplateExaminers";
import { Preview } from "./division/ReportCards";

function usePrivate(scope, load) {
  return useQuery({
    queryKey: ["guardian-reports", ...scope],
    queryFn: ({ signal }) => load(signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
    refetchOnWindowFocus: "always",
  });
}
function Card({ account, learner, publication, back }) {
  const q = usePrivate([account, learner, publication], (signal) => api.card(learner, publication, signal));
  return (
    <>
      <button className="btn-secondary" onClick={back}>
        Back to reports
      </button>
      <Notice query={q} />
      {q.isSuccess && (
        <>
          <h2>
            {q.data.title} · {q.data.branding.term_name} · {q.data.branding.academic_year_name}
          </h2>
          <Preview data={q.data} />
        </>
      )}
    </>
  );
}
export function GuardianReportList({ account, learner }) {
  const [page, setPage] = useState(1),
    [publication, view] = useState(null);
  const q = usePrivate([account, learner, "list", page], (signal) => api.reports(learner, page, signal));
  if (publication)
    return (
      <Card
        {...{ account, learner, publication }}
        back={() => {
          view(null);
          q.refetch();
        }}
      />
    );
  return (
    <>
      <Notice query={q} />
      {q.isSuccess && (
        <>
          {!q.data.data.length && (
            <p>
              {page === 1 && !q.data.meta.has_more
                ? "No published report cards yet."
                : "No current reports on this page."}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {q.data.data.map((item) => (
              <button
                key={item.publication_id}
                className="settings-box space-y-2 text-left hover:border-teal-600"
                onClick={() => view(item.publication_id)}
              >
                <span className="exam-kicker">
                  {item.kind === "TERM" ? "Weighted term" : "Examination"} · {item.academic_year_name}
                </span>
                <strong className="block text-lg">{item.title}</strong>
                <span className="block">
                  {item.division_name} · {item.term_name}
                </span>
                <span className="block text-sm text-slate-600">
                  Published {new Date(item.published_at).toLocaleDateString()} · v{item.version}
                </span>
                <span className="inline-flex gap-2 items-center font-semibold text-teal-800">
                  <FileText size={18} />
                  View report
                </span>
              </button>
            ))}
          </div>
          {(page > 1 || q.data.meta.has_more) && (
            <nav className="flex items-center justify-between" aria-label="Report pages">
              <button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous reports
              </button>
              <span>{page}</span>
              <button
                className="btn-secondary"
                disabled={!q.data.meta.has_more}
                onClick={() => setPage(page + 1)}
              >
                Next reports
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
function Directory({ account, initial }) {
  const q = usePrivate([account, "learners"], api.learners);
  const [selected, set] = useState(initial);
  const learner =
    q.data?.find((l) => l.learner_id === selected)?.learner_id ?? (!selected ? q.data?.[0]?.learner_id : "");
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Notice query={q} />
      {q.isSuccess &&
        (q.data.length ? (
          <>
            <label className="block font-semibold">
              Report learner
              <select className="input-field" value={learner} onChange={(e) => set(e.target.value)}>
                {!learner && <option value="">Choose a linked learner</option>}
                {q.data.map((l) => (
                  <option key={l.learner_id} value={l.learner_id}>
                    {l.first_name} {l.last_name} · {l.admission_number}
                  </option>
                ))}
              </select>
            </label>
            {learner && <GuardianReportList key={learner} account={account} learner={learner} />}
          </>
        ) : (
          <p>No verified learners are linked to this account.</p>
        ))}
    </div>
  );
}
export default function GuardianReports({ initial }) {
  const { user, roles, role } = useAuth();
  const [open, show] = useState(false);
  if (
    !(roles?.length ? roles : [role]).some((r) =>
      ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"].includes(r),
    )
  )
    return null;
  const account = user?.id ?? user?.email;
  return (
    <>
      <button className="btn-primary inline-flex items-center gap-2" onClick={() => show(true)}>
        <FileText size={18} />
        Published report cards
      </button>
      {open && (
        <Dialog
          fullscreen
          title="Published report cards"
          onClose={() => show(false)}
          headerAction={
            <button className="btn-secondary" onClick={() => show(false)}>
              Close reports
            </button>
          }
        >
          <Directory key={account} account={account} initial={initial} />
        </Dialog>
      )}
    </>
  );
}
