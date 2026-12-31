import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { canReview } from "../settings/accessRules";
import { examinationResultsApi } from "../../api/examinationResults.api";

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

export default function Readiness() {
  const { access, accessQuery, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const exam = params.get("examinationId")?.toLowerCase();
  const classId = params.get("classId")?.toLowerCase();
  const complete = uuid.test(exam) && uuid.test(classId);
  const allowed = canReview(access, classId);
  const query = useQuery({
    queryKey: ["delegated-readiness", user.id, exam, classId],
    queryFn: () => examinationResultsApi.readiness(exam, classId),
    enabled: complete && allowed,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  });
  return (
    <div className="settings-home space-y-4">
      <header className="settings-banner">
        <p>Read-only review</p>
        <h1>Exam readiness</h1>
      </header>
      <section className="settings-box space-y-4">
        {accessQuery?.isPending ? (
          <p role="status">Checking access…</p>
        ) : accessQuery?.isError ? (
          <button className="btn-secondary" onClick={() => accessQuery.refetch()}>
            Retry access check
          </button>
        ) : !allowed ? (
          <p role="alert">You don’t have readiness access for this scope.</p>
        ) : !complete ? (
          <OpenLink onOpen={setParams} />
        ) : query.isError ? (
          <p role="alert">
            {query.error.status === 403 ? "You don’t have access to this class." : query.error.message}{" "}
            <button className="btn-secondary" onClick={() => query.refetch()}>
              Retry
            </button>
          </p>
        ) : query.isPending ? (
          <p role="status">Checking assessment records…</p>
        ) : (
          <Findings
            key={exam + classId}
            items={query.data.data}
            refresh={query.refetch}
            busy={query.isFetching}
          />
        )}
      </section>
    </div>
  );
}

function Findings({ items, refresh, busy }) {
  const [issuesOnly, setIssuesOnly] = useState(false);
  const issues = items.filter((r) => r.code || r.blockers?.length || r.calculation_status !== "COMPLETE");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          {issues.length} of {items.length} checks need attention
        </h2>
        <button className="btn-secondary" disabled={busy} onClick={() => refresh()}>
          Refresh
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={issuesOnly} onChange={(e) => setIssuesOnly(e.target.checked)} />
        Show issues only
      </label>
      {(issuesOnly ? issues : items).map((row, i) => (
        <article key={i} className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
          <strong>{(row.code || row.calculation_status || "Pending").replaceAll("_", " ")}</strong>
          {row.learner_id && <p className="break-all">Learner · {row.learner_id}</p>}
          <p className="break-all">
            {row.examination_subject_id ? "Subject · " + row.examination_subject_id : "Overall"}
          </p>
          {row.blockers?.map((b, j) => (
            <p key={j} className="text-amber-900">
              {String(b.code || b).replaceAll("_", " ")}
            </p>
          ))}
        </article>
      ))}
    </>
  );
}

function OpenLink({ onOpen }) {
  const [error, setError] = useState(false);
  function submit(event) {
    event.preventDefault();
    try {
      const url = new URL(new FormData(event.currentTarget).get("link").trim(), window.location.origin);
      const examinationId = url.searchParams.get("examinationId");
      const classId = url.searchParams.get("classId");
      if (
        url.origin === window.location.origin &&
        url.pathname === "/readiness" &&
        uuid.test(examinationId) &&
        uuid.test(classId)
      ) {
        onOpen({ examinationId, classId });
        return;
      }
    } catch {
      // An invalid URL stays on this screen.
    }
    setError(true);
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <p>Paste the class readiness link shared by your administrator from Result review.</p>
      <label className="block">
        Readiness link
        <input
          name="link"
          required
          className="input-field"
          autoComplete="off"
          inputMode="url"
          onChange={() => setError(false)}
        />
      </label>
      {error && <p role="alert">Use a valid readiness link from this school portal.</p>}
      <button className="btn-primary">Open readiness</button>
    </form>
  );
}
