import { useState } from "react";
import { Search, LayoutGrid, Rows3 } from "lucide-react";
import { StudentAvatar } from "../../components/ui/StudentAvatar";
import StatusBadge from "../../components/ui/StatusBadge";
import { List, Load, Pager } from "./Common";
import { useSchool } from "./useSchool";

export function StudentCards({ select }) {
  const [grid, setGrid] = useState(true);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useSchool("@learnerSearch", { page, limit: 20, search }, !!search);
  const renderRows = (rows) => (
    <ul className={grid ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3" : "divide-y divide-slate-100"}>
      {rows.map((r) => (
        <li
          key={r.id}
          className={grid ? "rounded-2xl border border-slate-200 p-4 hover:border-teal-400" : "py-3"}
        >
          <div className="flex flex-wrap items-center gap-3">
            <StudentAvatar student={r} />
            <div className="min-w-28 flex-1 break-words">
              <strong className="text-navy-950">
                {r.first_name} {r.last_name}
              </strong>
              <p className="mt-0.5 text-xs text-slate-500">{r.admission_number}</p>
            </div>
            <div
              className={
                "flex flex-wrap items-center justify-between gap-2 " +
                (grid ? "w-full border-t border-slate-100 pt-3" : "")
              }
            >
              {r.status && <StatusBadge status={r.status} />}
              <button className="btn-secondary ml-auto" onClick={() => select(r.id)}>
                View record
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          className="flex min-w-0 flex-1 basis-72 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(text.trim());
          }}
        >
          <input
            type="search"
            className="input-field min-w-0 flex-1"
            aria-label="Student by name or admission number"
            maxLength={120}
            placeholder="Name or admission no."
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value.trim()) setSearch("");
            }}
          />
          <button aria-label="Search all students" className="btn-primary">
            <Search size={17} aria-hidden="true" />
          </button>
        </form>
        <div role="group" aria-label="Directory layout" className="flex rounded-xl bg-slate-100 p-1">
          {[
            [true, LayoutGrid, "Cards"],
            [false, Rows3, "List"],
          ].map(([mode, Icon, label]) => (
            <button
              key={label}
              aria-pressed={mode === grid}
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm"
              onClick={() => setGrid(mode)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
      {!search && (
        <div className="space-y-3">
          <List
            path="students"
            filter="status"
            values={["ACTIVE", "SUSPENDED", "TRANSFERRED", "GRADUATED", "DROPPED_OUT", "INACTIVE"]}
          >
            {renderRows}
          </List>
        </div>
      )}
      {search && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-all">All statuses · “{search}”</span>
            <button
              className="btn-secondary"
              onClick={() => {
                setSearch("");
                setText("");
              }}
            >
              Clear search
            </button>
          </div>
          <Load query={query}>
            {({ data, meta }) => (
              <>
                {data.length ? renderRows(data) : <p>No matching students.</p>}
                {(page > 1 || meta?.total_pages > 1) && (
                  <Pager page={page} setPage={setPage} hasNext={page < meta?.total_pages} />
                )}
              </>
            )}
          </Load>
        </>
      )}
    </>
  );
}
