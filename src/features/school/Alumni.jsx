import { useState } from "react";
import { Panel, Pager, Field } from "./Common";
import { Profile } from "./Directory";
import { useSchool } from "./useSchool";
import { StudentAvatar } from "../../components/ui/StudentAvatar";
import { ErrorMessage } from "../academic/AcademicCommon";

const groups = {
  GRADUATED: "Graduates",
  TRANSFERRED: "Transferred out",
  DROPPED_OUT: "Dropped out",
  INACTIVE: "Legacy inactive",
};

function ArchivePage({ status, plans }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [id, setId] = useState(null);
  const query = useSchool("students?page=" + page + "&limit=20&status=" + status);
  const rows = query.data ?? [];
  const matches = rows.filter(
    (s) =>
      s.status === status &&
      [s.first_name, s.last_name, s.admission_number]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <Field
        label="Find by name or admission number on this page"
        type="search"
        optional
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {query.isLoading ? (
        <p role="status">Loading records…</p>
      ) : query.isError ? (
        <>
          <ErrorMessage error={query.error} />
          <button className="btn-secondary" onClick={() => query.refetch()}>
            Retry
          </button>
        </>
      ) : (
        <>
          {!matches.length && <p role="status">No matching records on this page.</p>}
          <ul className="grid gap-3 lg:grid-cols-2">
            {matches.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-4"
              >
                <StudentAvatar student={s} size="sm" />
                <div className="min-w-28 flex-1 wrap-anywhere">
                  <strong>
                    {s.first_name} {s.last_name}
                  </strong>
                  <p>{s.admission_number}</p>
                </div>
                <button className="btn-secondary" onClick={() => setId(s.id)}>
                  View history
                </button>
              </li>
            ))}
          </ul>
          {(page > 1 || rows.length === 20) && (
            <Pager
              page={page}
              setPage={(p) => {
                setSearch("");
                setPage(p);
              }}
              hasNext={rows.length === 20}
            />
          )}
        </>
      )}
      {id && <Profile id={id} plans={plans} initialTab="Status" close={() => setId(null)} />}
    </>
  );
}
export default function Alumni({ plans }) {
  const [status, setStatus] = useState("GRADUATED");
  return (
    <Panel title="Alumni and former students">
      <p>Open a record to see the exit date and reason, class placements and fee history.</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Archive status">
        {Object.entries(groups).map(([key, label]) => (
          <button
            key={key}
            className="min-h-11 shrink-0 rounded-xl bg-slate-100 px-3 font-medium aria-pressed:bg-teal-800 aria-pressed:text-white"
            aria-pressed={key === status}
            onClick={() => setStatus(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <ArchivePage key={status} status={status} plans={plans} />
    </Panel>
  );
}
