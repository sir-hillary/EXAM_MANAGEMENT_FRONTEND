import { useState } from "react";

export default function RosterFinder({ roster, onJump }) {
  const [text, setText] = useState("");
  const query = text.trim().toLowerCase();
  const matches = query
    ? roster.filter((row) =>
        [row.first_name, row.last_name, row.admission_number].join(" ").toLowerCase().includes(query),
      )
    : [];
  function jump(row) {
    setText("");
    onJump(row);
  }
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <label className="block text-sm font-semibold text-slate-700">
        Find a learner on this page
        <input
          className="input-field mt-1"
          placeholder="Name or admission number"
          type="search"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && matches.length === 1) jump(matches[0]);
          }}
        />
      </label>
      {query && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span aria-live="polite">
            {matches.length ? matches.length + " found" : "No matches on this page"}
          </span>
          {matches.slice(0, 5).map((row) => (
            <button key={row.learner_id} type="button" className="btn-secondary" onClick={() => jump(row)}>
              Go to {row.first_name} {row.last_name} · {row.admission_number}
            </button>
          ))}
          {matches.length > 5 && <span>Refine your search to see more matches.</span>}
        </div>
      )}
    </div>
  );
}
