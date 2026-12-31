import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { divisionPapers as api } from "../../api/divisionAssessments.api";
import Dialog from "../../components/ui/Dialog";
import Pagination from "../../components/ui/Pagination";
import { Notice } from "../examinations/templates/TemplateExaminers";
import { formatAssessmentDate, paperStatusLabel } from "./assessmentUtils";

function History({ paper, learner, scope, close }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [...scope, "history", paper, learner?.learner_id, page],
    queryFn: () => api.history(paper, { page, limit: 10, learner_id: learner?.learner_id }),
    gcTime: 0,
    retry: false,
  });
  return (
    <Dialog
      title={learner ? learner.first_name + " " + learner.last_name + " · Marks" : "Paper history"}
      onClose={close}
    >
      <Notice query={query} />
      {query.data?.data.length === 0 && <p>No history yet.</p>}
      {query.data?.data.map((row) => (
        <article className="border-b py-3 text-sm" key={row.revision ?? row.metadata.revision}>
          <strong>
            {learner
              ? row.assessment_outcome.replaceAll("_", " ") + " · " + (row.marks_obtained ?? "—")
              : row.action.replace("DIVISION_PAPER_", "")}
          </strong>
          <p>
            Revision {row.revision ?? row.metadata.revision} ·{" "}
            {formatAssessmentDate(row.recorded_at ?? row.occurred_at)}
          </p>
          <p>{row.reason ?? row.metadata?.reason}</p>
        </article>
      ))}
      <Pagination meta={query.data?.meta} page={page} setPage={setPage} />
    </Dialog>
  );
}

function issue(row, max) {
  const { assessment_outcome: outcome, marks_obtained: mark, reason } = row;
  if (outcome === "ASSESSED" && (mark == null || mark === "")) return "Enter a mark, including zero.";
  if (mark != null && mark !== "" && (!/^\d+(\.\d{1,2})?$/.test(String(mark)) || Number(mark) > max))
    return "Use 0–" + max + " with up to two decimals.";
  if (["INCOMPLETE", "NOT_ASSESSED"].includes(outcome) && !reason?.trim()) return "Add a reason.";
}
function payload({ learner_id, assessment_outcome, marks_obtained, reason }) {
  return {
    learner_id,
    assessment_outcome,
    marks_obtained: marks_obtained == null || marks_obtained === "" ? null : Number(marks_obtained),
    reason: reason?.trim() || null,
  };
}
function move(e) {
  if (!["Enter", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  e.preventDefault();
  const inputs = Array.from(e.target.closest("section").querySelectorAll("input[data-mark]:enabled"));
  const next = inputs[inputs.indexOf(e.target) + (e.key === "ArrowUp" || e.shiftKey ? -1 : 1)];
  next?.focus();
  next?.select();
}
function Row({ row, max, admin, locked, update, history, invalid }) {
  const name = row.first_name + " " + row.last_name;
  const outcome = row.assessment_outcome;
  const disabled = locked || !row.fee_cleared;
  return (
    <article className="grid min-w-0 gap-2 border-t border-slate-200 py-3 sm:grid-cols-[1fr_11rem_8rem] sm:items-center">
      <div className="col-span-2 sm:col-span-1">
        <strong>{name}</strong>
        <p className="text-xs text-slate-600">{row.admission_number}</p>
        {!row.fee_cleared && <p className="text-sm font-semibold text-amber-800">Fee clearance pending</p>}
        {admin && (
          <button className="text-sm underline py-2" onClick={history}>
            Mark history
          </button>
        )}
      </div>
      <select
        className="input-field min-w-0"
        disabled={disabled}
        aria-label={"Outcome for " + name}
        value={outcome || ""}
        onChange={(e) => {
          const next = e.target.value;
          update({
            assessment_outcome: next,
            marks_obtained:
              next === "ABSENT"
                ? 0
                : next === "NOT_ASSESSED" || outcome === "ABSENT"
                  ? null
                  : row.marks_obtained,
            reason: null,
          });
        }}
      >
        <option value="" disabled>
          Unmarked
        </option>
        <option value="ASSESSED">Assessed</option>
        <option value="ABSENT">Absent</option>
        <option value="NOT_ASSESSED">Not assessed</option>
        <option value="INCOMPLETE">Incomplete</option>
      </select>
      <input
        data-mark=""
        className="input-field min-w-0 text-right tabular-nums"
        aria-label={"Marks for " + name}
        inputMode="decimal"
        disabled={disabled || ["ABSENT", "NOT_ASSESSED"].includes(outcome)}
        placeholder={"/ " + max}
        value={row.marks_obtained ?? ""}
        onKeyDown={move}
        onChange={(e) =>
          update({ assessment_outcome: outcome || "ASSESSED", marks_obtained: e.target.value })
        }
      />
      {(row.reason || ["INCOMPLETE", "NOT_ASSESSED"].includes(outcome)) && (
        <input
          aria-label={"Reason for " + name}
          disabled={disabled}
          maxLength={1000}
          placeholder="Reason"
          className="input-field col-span-full"
          value={row.reason ?? ""}
          onChange={(e) => update({ reason: e.target.value })}
        />
      )}
      {invalid && <p className="text-red-700 col-span-full text-sm">{invalid}</p>}
    </article>
  );
}

export default function DivisionEntry({ initial, admin, back, scope, reload }) {
  const [paper, setPaper] = useState(initial),
    [edits, setEdits] = useState({}),
    [busy, setBusy] = useState(false),
    [failure, fail] = useState(null);
  const [modal, open] = useState(null),
    [reason, setReason] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("");
  const controls = useRef(null);
  const cache = useQueryClient(),
    running = useRef(false);
  const { paper_id: id, maximum_marks: max, status, revision } = paper;
  const locked = admin || status === "SUBMITTED" || !paper.examiner_eligible;
  const changed = Object.values(edits);
  const invalid = changed.some((r) => issue(r, max));
  const pending = changed.length > 0;
  const rows = paper.roster.map((r) => edits[r.learner_id] ?? r);
  const resolved = (r) => !!r.assessment_outcome && r.assessment_outcome !== "INCOMPLETE" && !issue(r, max);
  const done = rows.filter(resolved).length,
    holds = rows.filter((r) => !r.fee_cleared).length;
  const canSubmit =
    !locked && !pending && !busy && !failure && !!rows.length && done === rows.length && !holds;
  const review = (selection) => {
    setSearch("");
    setFilter(selection);
  };
  const visible = rows.filter(
    (r) =>
      (!filter || (filter === "fees" ? !r.fee_cleared
        : filter === "edits" ? edits[r.learner_id]
        : !resolved(r) || edits[r.learner_id])) &&
      [r.first_name + " " + r.last_name, r.admission_number]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const perform = useCallback(
    async (action) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      fail(null);
      try {
        if (action === "reload") {
          await reload();
          return;
        }
        const batch = Object.values(edits).slice(0, 500);
        const result =
          action === "save"
            ? await api.save(id, revision, batch.map(payload))
            : action === "submit"
              ? await api.submit(id, revision)
              : await api.reopen(id, revision, reason.trim());
        setPaper((prev) => ({
          ...prev,
          ...result,
          roster: prev.roster.map((r) =>
            action === "save" && batch.includes(edits[r.learner_id])
              ? { ...r, ...payload(edits[r.learner_id]) }
              : r,
          ),
        }));
        if (action === "save")
          setEdits((current) =>
            Object.fromEntries(Object.entries(current).filter(([, value]) => !batch.includes(value))),
          );
        open(null);
        setReason("");
        cache.invalidateQueries({ queryKey: [...scope, "list"] });
      } catch (error) {
        fail(error);
        open(null);
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [cache, edits, id, reason, reload, revision, scope],
  );
  useEffect(() => {
    if (modal || locked || busy || failure || invalid || !pending) return;
    const timer = setTimeout(() => perform("save"), 1100);
    return () => clearTimeout(timer);
  }, [modal, locked, busy, failure, invalid, pending, perform]);
  useEffect(() => {
    if (!pending) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const guard = (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey) return;
      if (busy || !window.confirm("Discard unsaved marks?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", guard, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("click", guard, true);
      window.removeEventListener("beforeunload", warn);
    };
  }, [pending, busy]);
  return (
    <>
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="exam-kicker">
            {paper.class_name} · {paperStatusLabel(status)}
          </p>
          <h1>
            {paper.subject.name} · /{max}
          </h1>
          <p>
            {paper.title} · {paper.subject.components.map((c) => c.subject_name).join(" + ")}
          </p>
        </div>
        <Link
          to={back}
          className="btn-secondary"
          onClick={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          Division papers
        </Link>
      </header>
      <div className="exam-summary">
        <div>
          <strong>
            {done}/{rows.length}
          </strong>
          Resolved
        </div>
        <div>
          <strong>{holds}</strong>Fee holds
        </div>
        <div>
          <strong>{rows.length - done}</strong>Outstanding
        </div>
      </div>
      <div ref={controls} tabIndex={-1} role="group" aria-label="Paper actions" className="settings-box flex flex-wrap gap-3 items-center scroll-mt-24">
        <span className="grow text-sm" role="status">
          {busy
            ? "Working…"
            : pending
              ? invalid
                ? "Check unsaved entries"
                : changed.length + " unsaved"
              : locked
                ? "Read only"
                : "Saved"}{" "}
          · Revision {revision}
        </span>
        {admin && (
          <button className="btn-secondary" onClick={() => open({ history: true })}>
            Paper history
          </button>
        )}
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() => (pending ? open("reload") : perform("reload"))}
        >
          Refresh roster
        </button>
        {!locked && (
          <>
            <button
              className="btn-secondary"
              disabled={!pending || busy || invalid || !!failure}
              onClick={() => perform("save")}
            >
              Save now
            </button>
            <button disabled={!canSubmit} className="btn-primary" onClick={() => open("submit")}>
              Submit paper
            </button>
          </>
        )}
        {admin && status === "SUBMITTED" && (
          <button className="btn-primary" disabled={busy} onClick={() => open("reopen")}>
            Reopen paper
          </button>
        )}
      </div>
      {!admin && (
        <div className="settings-box space-y-2 text-sm">
          <progress className="exam-progress w-full accent-teal-600" aria-label="Resolved learners"
            value={done} max={rows.length || 1} />
          <p aria-live="polite" className="font-semibold">
            {status === "SUBMITTED" ? "Paper submitted. Ask an administrator to reopen it for corrections."
              : locked ? "Your assignment needs review before you can enter marks."
              : !rows.length ? "No learners on this paper. Ask an administrator to check the roster."
              : failure ? "Resolve the error before submitting."
              : invalid ? "Correct invalid marks or missing reasons before saving."
              : busy || pending ? "Wait for your changes to save before submitting."
              : canSubmit ? "All entries saved. Ready to submit."
              : "Resolve outstanding entries and clear any fee holds before submitting."}
          </p>
          {!locked && (
            <div className="flex flex-wrap gap-2">
              {invalid && <button className="btn-secondary" onClick={() => review("edits")}>Check edits</button>}
              {done < rows.length && <button className="btn-secondary" onClick={() => review("open")}>Review outstanding</button>}
              {holds > 0 && <button className="btn-secondary" onClick={() => review("fees")}>Review fee holds</button>}
              {(filter || search) && <button className="btn-secondary" onClick={() => review("")}>Show full roster</button>}
            </div>
          )}
        </div>
      )}
      {failure && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">
          {failure.message} {pending && "Autosave paused. Refresh to load the latest roster."}
          {pending && failure.status !== 409 && !invalid && (
            <button className="btn-secondary" onClick={() => perform("save")}>
              Retry save
            </button>
          )}
        </div>
      )}
      <section className="settings-box space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            className="input-field"
            type="search"
            aria-label="Find learner"
            placeholder="Name or admission number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="input-field"
            aria-label="Filter learners"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All learners</option>
            <option value="open">Outstanding</option>
            <option value="fees">Fee holds</option>
            {!locked && <option value="edits">Unsaved entries</option>}
          </select>
        </div>
        {!locked && (
          <p className="text-sm">Enter or ↑ ↓ moves between marks. Valid changes save automatically.</p>
        )}
        {!visible.length && <p>No learners in this view.</p>}
        {visible.map((row) => (
          <Row
            key={row.learner_id}
            row={row}
            admin={admin}
            max={max}
            locked={locked || (busy && !pending) || (!!modal && !modal.history)}
            invalid={issue(row, max)}
            update={(patch) => setEdits((prev) => ({ ...prev, [row.learner_id]: { ...row, ...patch } }))}
            history={() => open({ history: true, learner: row })}
          />
        ))}
      </section>
      {!locked && visible.length > 5 && (
        <button className="btn-secondary w-full" onClick={() => {
          controls.current.focus({ preventScroll: true });
          controls.current.scrollIntoView({ block: "start" });
        }}>
          Back to save and submission · {done}/{rows.length} resolved
        </button>
      )}
      {modal?.history ? (
        <History scope={scope} paper={id} learner={modal.learner} close={() => open(null)} />
      ) : (
        modal && (
          <Dialog
            title={
              modal === "submit"
                ? "Submit and lock paper?"
                : modal === "reload"
                  ? "Discard unsaved marks?"
                  : "Reopen paper?"
            }
            busy={busy}
            onClose={() => open(null)}
          >
            {modal === "reopen" ? (
              <label>
                Reason for reopening
                <textarea
                  className="input-field"
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            ) : (
              <p>
                {modal === "submit"
                  ? done + " assessments will be locked. Only an administrator can reopen this paper."
                  : "Refreshing replaces your changes with the latest saved marks."}
              </p>
            )}
            <button
              className="btn-primary mt-3"
              disabled={busy || (modal === "reopen" && !reason.trim())}
              onClick={() => perform(modal)}
            >
              Confirm {modal}
            </button>
          </Dialog>
        )
      )}
    </>
  );
}
