import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileSpreadsheet, UsersRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { downloadTemplate, guardianReviews, previewFile } from "../../api/studentImports";
import { school } from "../../api/school.api";
import ImportReview from "./ImportReview";
import { Panel, Load, Field, Check, PlanPicker } from "./Common";
import { useSchool } from "./useSchool";

function ClassOptions({ plan, date }) {
  const query = useSchool(
    "admissions/options?plan_id=" +
      encodeURIComponent(plan) +
      (date ? "&starts_on=" + encodeURIComponent(date) : ""),
  );
  return (
    <details className="rounded-xl bg-slate-50 p-3">
      <summary className="cursor-pointer py-1 font-semibold">Class references for optional overrides</summary>
      <Load query={query}>
        {(data) =>
          data.classes.map((c) => (
            <p key={c.class_id} className="mt-2">
              {c.class_name} · {c.available === null ? "No capacity limit" : c.available + " available"}
              <code className="block select-all break-all">{c.class_id}</code>
            </p>
          ))
        }
      </Load>
    </details>
  );
}

function Workflow({ plans, kind, navigate, policy, busy, setBusy }) {
  const guardians = kind === "guardians";
  const [mode, setMode] = useState(policy?.workflow === "DIRECT" ? "DIRECT" : "FORMAL");
  const direct = !guardians && mode === "DIRECT";
  const [plan, setPlan] = useState("");
  const [date, setDate] = useState("");
  const [file, setFile] = useState(null);
  const [review, setReview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [verified, verify] = useState(false);
  const [approved, approve] = useState(false);
  const running = useRef(false);
  const cache = useQueryClient();
  const selected = plans.find((p) => p.id === plan);
  const report = review?.report;
  const [reviewed, setReviewed] = useState(() => new Set());
  const families = guardianReviews(report);
  const complete = [...families.keys()].every((id) => id && reviewed.has(id));
  function acknowledge(id, checked) {
    setReviewed((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    verify(false);
    approve(false);
  }
  const ready =
    (guardians || !!selected) &&
    report?.valid === true &&
    !!report.preview_hash &&
    !report.errors.length &&
    report.rows.length > 0 &&
    report.summary.total === report.rows.length &&
    report.summary.accepted === report.rows.length;
  function reset() {
    setReviewed(new Set());
    setReview(null);
    verify(false);
    approve(false);
    setError("");
  }
  async function perform(label, fn) {
    if (running.current) return;
    running.current = true;
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      if (label === "Saving") {
        reset();
        setFile(null);
        setError(
          e.status === 409
            ? "Records or settings changed. Preview the file again."
            : !e.status || e.status >= 500
              ? "Could not confirm the outcome. Check existing records before previewing again."
              : e.message,
        );
      } else setError(e.message || "Import unavailable. Try again.");
    } finally {
      running.current = false;
      setBusy("");
    }
  }
  function preview() {
    perform("Checking rows", async () => {
      const options = guardians
        ? {}
        : { mode, plan_id: plan, ...(direct && date ? { starts_on: date } : {}) };
      setReview(await previewFile(kind, file, options));
    });
  }
  function commit() {
    if (!ready || !complete || !verified || (direct && !approved)) return;
    perform("Saving", async () => {
      const saved = await school(kind + "/import/commit", {
        ...review.payload,
        preview_hash: report.preview_hash,
        confirm: true,
        ...(!guardians ? { guardian_verified: true } : {}),
        ...(direct ? { admission_approved: true } : {}),
      });
      if (!Array.isArray(saved?.rows)) throw Error();
      setResult(saved);
      setReviewed(new Set());
      if (direct) void cache.invalidateQueries({ queryKey: ["admin-overview", "/academic/learners"] });
      setReview(null);
      setFile(null);
      for (const key of [
        "school",
        "academic",
        "identity",
        "attendance",
        "dashboard",
        "examinations",
        "assessment-paper",
        "school-configuration",
        "finance",
      ])
        void cache.invalidateQueries({ queryKey: [key] });
    });
  }
  const destination = guardians ? "Guardians" : direct ? "Students" : "Admissions";
  if (result)
    return (
      <Panel title="Import complete">
        <CheckCircle2 className="text-teal-700" size={32} />
        <p role="status">
          {result.rows.length}{" "}
          {guardians ? "guardian contacts" : direct ? "student enrollments" : "applications"} saved.
        </p>
        {direct && (
          <ul className="max-h-[40dvh] overflow-auto divide-y">
            {result.rows.map((r) => (
              <li className="py-2" key={r.row}>
                Row {r.row} · {r.admission_number}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => navigate(destination)}>
            Open {destination}
          </button>
          <button
            className="btn-secondary"
            onClick={() => {
              reset();
              setResult(null);
            }}
          >
            Import another file
          </button>
        </div>
      </Panel>
    );
  return (
    <Panel title={review ? "2 · Review and confirm" : "1 · Prepare your file"}>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">
          {error}
        </p>
      )}
      {busy && <p role="status">{busy}…</p>}
      <fieldset disabled={!!busy} className="space-y-4">
        {!review ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {["csv", "xlsx"].map((format) => (
                <button
                  className="btn-secondary inline-flex items-center justify-center gap-2"
                  key={format}
                  onClick={() => perform("Downloading", () => downloadTemplate(kind, format))}
                >
                  <Download size={16} />
                  {format === "csv" ? "CSV" : "Excel"} template
                </button>
              ))}
            </div>
            <p>
              Use the original headings and one sheet. Keep phones as text and include a guardian phone or
              email. No formulas.
            </p>
            {guardians ? (
              <p>Only new contacts will be created. This will not create logins or link learners.</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Admission workflow"
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    options={[
                      { id: "FORMAL", name: "Formal applications" },
                      { id: "DIRECT", name: "Direct enrollment" },
                    ].filter((m) => policy.workflow === "BOTH" || policy.workflow === m.id)}
                  />
                  <PlanPicker plans={plans} value={plan} onChange={(e) => setPlan(e.target.value)} />
                </div>
                {!plans.length && (
                  <button className="btn-secondary" onClick={() => navigate("Fee plans")}>
                    Set up an enrollment plan
                  </button>
                )}
                <p>
                  One student per row. Repeat the same guardian details for siblings. Use YYYY-MM-DD, gender
                  F, M or UNSPECIFIED and residence {policy.residences?.join(" or ")}.
                </p>
                {direct ? (
                  <>
                    <Field
                      label="Enrollment date (optional)"
                      type="date"
                      optional
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                    <p>
                      Leave the date blank for term start. Leave class_id blank for automatic placement,
                      including single-class grades. Entry marks are optional (0–100).
                    </p>
                    {policy.initial_payment === "REQUIRED" && (
                      <p className="rounded-xl bg-amber-50 p-3">
                        Initial payment required. Use individual registration to collect payment or choose
                        formal applications where available.
                      </p>
                    )}
                    {selected && <ClassOptions plan={plan} date={date} />}
                  </>
                ) : (
                  <p>
                    Creates applications only. Leave class_id and entry_mark blank. Enrollment and billing
                    follow approval.
                  </p>
                )}
                <p className="text-slate-600">
                  Keep medical details, identity numbers and payment records out of this file.
                </p>
              </>
            )}
            <label className="block rounded-xl border border-dashed border-teal-500 bg-teal-50 p-4 font-semibold text-teal-950">
              Choose import file
              <input
                className="mt-3 block w-full min-w-0 text-sm file:mr-2 file:min-h-11 file:rounded-xl file:bg-teal-800 file:px-3 file:text-white"
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError("");
                }}
              />
            </label>
            <p>1–100 rows · Up to 67,500 bytes</p>
            <button
              className="btn-primary w-full sm:w-auto"
              disabled={!file || (!guardians && !selected)}
              onClick={preview}
            >
              Preview import
            </button>
          </>
        ) : (
          <>
            <p className="rounded-xl bg-teal-50 p-3 wrap-anywhere">
              {file.name} ·{" "}
              {guardians
                ? "Guardian contacts"
                : (direct ? "Direct enrollment" : "Formal applications") +
                  " · " +
                  selected?.grade +
                  " · " +
                  selected?.term}
            </p>
            <ImportReview
              families={families}
              reviewed={reviewed}
              acknowledge={acknowledge}
              report={report}
              direct={direct}
              start={review.payload.starts_on}
            />
            {!ready ? (
              <p role="alert">Nothing saved. Correct the file and preview again.</p>
            ) : (
              <>
                <p>
                  Compare every row with the original file. Confirmation imports the entire file, including
                  rows hidden by filters.
                </p>
                <Check
                  label={
                    guardians
                      ? "I reviewed all new contacts."
                      : "I verified every guardian relationship, including existing matches."
                  }
                  disabled={!complete}
                  checked={verified}
                  onChange={(e) => verify(e.target.checked)}
                />
                {direct && (
                  <Check
                    label="I approve these enrollments, guardian access and invoices."
                    disabled={!complete}
                    checked={approved}
                    onChange={(e) => approve(e.target.checked)}
                  />
                )}
              </>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button
                className="btn-secondary"
                onClick={() => {
                  reset();
                  setFile(null);
                }}
              >
                Change file or settings
              </button>
              {ready && (
                <button
                  className="btn-primary"
                  disabled={!complete || !verified || (direct && !approved)}
                  onClick={commit}
                >
                  Confirm import
                </button>
              )}
            </div>
          </>
        )}
      </fieldset>
    </Panel>
  );
}

export default function BulkImport({ plans, navigate }) {
  const { user, role, roles = [role] } = useAuth();
  const admin = !!user?.id && roles.some((r) => ["admin", "SCHOOL_ADMIN"].includes(r));
  const [busy, setBusy] = useState("");
  const [kind, choose] = useState("admissions");
  const policy = useSchool("admissions/options", null, admin && kind === "admissions");
  if (!admin) return null;
  const form = (p) => (
    <Workflow
      busy={busy}
      setBusy={setBusy}
      key={[user.id, kind, p?.revision, p?.workflow].join(":")}
      policy={p}
      kind={kind}
      plans={plans}
      navigate={navigate}
    />
  );
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Import type">
        {[
          ["admissions", "Students with guardians", FileSpreadsheet],
          ["guardians", "Guardians only", UsersRound],
        ].map(([key, title, Icon]) => (
          <button
            key={key}
            aria-pressed={kind === key}
            className={
              "flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold " +
              (kind === key ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-200 bg-white")
            }
            disabled={!!busy}
            onClick={() => choose(key)}
          >
            <Icon size={20} className="shrink-0" />
            {title}
          </button>
        ))}
      </div>
      {kind === "guardians" ? form(null) : <Load query={policy}>{form}</Load>}
    </div>
  );
}
