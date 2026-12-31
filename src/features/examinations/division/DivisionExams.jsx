import DivisionNavigation from "../DivisionNavigation";
import ClearanceSettings from "../ClearanceSettings";
import "../examWorkspace.css";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import { academicApi } from "../../../api/academic.api";
import { configurationApi } from "../../../api/configuration.api";
import { divisionExams as api } from "../../../api/divisionExams.api";
import { templatesApi, allPages } from "../../../api/examinationTemplates.api";
import Pagination from "../../../components/ui/Pagination";
import { Notice } from "../templates/TemplateExaminers";
import Dialog from "../../../components/ui/Dialog";
import PaperReview from "./PaperReview";

const base = "/examinations/division";
function useLoad(scope, key, queryFn, enabled = true) {
  return useQuery({ queryKey: [...scope, ...key], queryFn, enabled, retry: false, staleTime: 0 });
}
function Picker({ label, query, value, onChange, filter = () => true, display = (row) => row.name }) {
  const rows = query.data?.filter(filter);
  return (
    <div className="min-w-0">
      <label className="block font-semibold">
        {label}
        <select
          className="input-field w-full"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select {label.toLowerCase()}</option>
          {rows?.map((r) => (
            <option key={r.id} value={r.id}>
              {display(r)}
            </option>
          ))}
        </select>
      </label>
      <Notice query={query} />
      {rows?.length === 0 && <p>No available options</p>}
    </div>
  );
}

function Creator({ scope, division, cancel }) {
  const navigate = useNavigate(),
    cache = useQueryClient();
  const [year, setYear] = useState(""),
    [term, setTerm] = useState(""),
    [version, setVersion] = useState("");
  const [title, setTitle] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [review, setReview] = useState(null),
    [choices, setChoices] = useState({}),
    [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const years = useLoad(scope, ["years"], () => allPages(academicApi.years));
  const terms = useLoad(scope, ["terms", year], () => allPages((p) => academicApi.terms(year, p)), !!year);
  const templates = useLoad(scope, ["templates", division.id], () =>
    allPages(({ page }) => templatesApi.list(division.id, page)),
  );
  const template = templates.data?.find((t) => t.id === version);
  const branding = useLoad(
    scope,
    ["branding", division.id, template?.configuration_version],
    () => configurationApi.divisionVersion(division.id, template.configuration_version),
    !!template,
  );
  const period = terms.data?.find((t) => t.id === term);
  function resetDates(id) {
    setTerm(id);
    setStart("");
    setEnd("");
  }
  function edit() {
    setReview(null);
    setChoices({});
    setError("");
    setDirty(false);
  }
  async function submit(save) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (save) {
        const created = await api.create({ ...review.input, preview_token: review.plan.preview_token });
        for (const key of ["division-exams", "examinations"]) cache.invalidateQueries({ queryKey: [key] });
        toast.success("Division draft created");
        navigate(base + "/" + created.examination_id, { replace: true });
      } else {
        const input = {
          title: title.trim(),
          term_id: term,
          template_version_id: version,
          starts_on: start,
          ends_on: end,
          assignment_ids: Object.values(choices),
        };
        const plan = await api.preview(input);
        setReview({ input, plan, version: template?.version ?? review?.version });
        setDirty(false);
      }
    } catch (e) {
      setError(e.message || "Could not complete the request.");
      if (review) setDirty(true);
    } finally {
      setBusy(false);
    }
  }
  const ready = review?.plan.valid && !dirty;
  return (
    <section
      className="settings-box space-y-4 text-sm"
      style={{ borderTop: "5px solid " + (branding.data?.configuration?.primary_color || "#0f766e") }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2>{division.name}</h2>
        <button className="btn-secondary" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
      <div className="exam-sections text-center font-semibold">
        {["1 · Setup", "2 · Examiners", "3 · Review"].map((label, i) => (
          <span
            key={label}
            className="rounded-xl p-2"
            aria-current={i === (!review ? 0 : ready ? 2 : 1) ? "page" : undefined}
          >
            {label}
          </span>
        ))}
      </div>
      {!review ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Picker
              label="Template"
              query={templates}
              value={version}
              display={(t) => t.name + " · v" + t.version + " · " + t.code}
              onChange={(id) => {
                setVersion(id);
                setTitle(templates.data.find((t) => t.id === id)?.name || "");
              }}
            />
            <label className="font-semibold">
              Exam title
              <input
                className="input-field"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {template && (
              <p className="sm:col-span-2">
                {template.subject_count} reporting subjects · Grading v{template.configuration_version} ·{" "}
                {template.level?.replaceAll("_", " ")}
              </p>
            )}
            <Picker
              label="Academic year"
              query={years}
              value={year}
              filter={(y) => y.status !== "CLOSED"}
              onChange={(id) => {
                setYear(id);
                resetDates("");
              }}
            />
            <Picker label="Term" query={terms} value={term} onChange={resetDates} />
            <label className="min-w-0 font-semibold">
              Start date
              <input
                type="date"
                required
                className="input-field w-full"
                min={period?.starts_on}
                max={period?.ends_on}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label className="min-w-0 font-semibold">
              End date
              <input
                type="date"
                required
                className="input-field w-full"
                min={start || period?.starts_on}
                max={period?.ends_on}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <p>All active classes in {division.name} are included. Streams are optional.</p>
            <button className="btn-primary" disabled={!period || !template || !title.trim()}>
              Preview examination
            </button>
          </fieldset>
        </form>
      ) : (
        <>
          <h2>
            {review.plan.title} · v{review.version}
          </h2>
          <p>
            {division.name} · {review.plan.starts_on} – {review.plan.ends_on}
          </p>
          <p role="status" className="rounded-xl bg-slate-100 p-3">
            {dirty
              ? "Refresh the preview before saving."
              : ready
                ? "Ready to create a draft. The class and paper plan will be fixed."
                : "Resolve the highlighted papers and preview again."}
          </p>
          <fieldset disabled={busy} className="min-w-0">
            <PaperReview
              plan={review.plan}
              choices={choices}
              choose={(key, value) => {
                setChoices({ ...choices, [key]: value });
                setDirty(true);
              }}
            />
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="btn-secondary" onClick={edit}>
              Edit setup
            </button>
            <button disabled={busy} className="btn-secondary" onClick={() => submit(false)}>
              Refresh preview
            </button>
            <button className="btn-primary grow" disabled={busy || !ready} onClick={() => submit(true)}>
              Create division draft
            </button>
          </div>
        </>
      )}
      {busy && <p role="status">Checking examination…</p>}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}

function Activation({ plan }) {
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const activate = useMutation({
    mutationFn: () => api.activate(plan.examination_id),
    retry: false,
    onSuccess: () => {
      setOpen(false);
      for (const key of ["division-exams", "examinations", "division-papers"])
        cache.invalidateQueries({ queryKey: [key] });
      toast.success("Examination activated");
    },
  });
  if (plan.status === "ACTIVE") return null;
  if (activate.isSuccess)
    return (
      <Link className="btn-primary" to={"/assessments/division?exam=" + plan.examination_id}>
        View division papers
      </Link>
    );
  if (plan.status !== "DRAFT") return null;
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>
        Activate division exam
      </button>
      {open && (
        <Dialog title="Activate examination?" busy={activate.isPending} onClose={() => setOpen(false)}>
          <p>
            {plan.title} · {plan.classes.length} classes. Activation opens mark entry for eligible examiners.
            This cannot be undone here.
          </p>
          {activate.isError && <p role="alert">{activate.error.message}</p>}
          <button
            className="btn-primary mt-4"
            disabled={activate.isPending}
            onClick={() => activate.mutate()}
          >
            Confirm activation
          </button>
        </Dialog>
      )}
    </>
  );
}

function Saved({ scope, id, divisions }) {
  const detail = useLoad(scope, ["detail", id], () => api.get(id));
  const plan = detail.data;
  const source = useLoad(
    scope,
    ["source", id],
    () => templatesApi.version(plan.template_id, plan.template_version),
    !!plan?.template_id,
  );
  const branding = useLoad(
    scope,
    ["branding", plan?.division_id, source.data?.configuration_version],
    () => configurationApi.divisionVersion(plan.division_id, source.data.configuration_version),
    !!source.data,
  );

  return (
    <>
      <Notice query={detail} />
      {plan && (
        <section
          className="settings-box space-y-3"
          style={{ borderTop: "5px solid " + (branding.data?.configuration?.primary_color || "#0f766e") }}
        >
          <p className="exam-kicker">
            {plan.status} · {divisions.data?.find((d) => d.id === plan.division_id)?.name} · Template v
            {plan.template_version}
          </p>
          <h2>{plan.title}</h2>
          {source.data && (
            <p>
              {source.data.name} · Grading v{source.data.configuration_version}
            </p>
          )}
          <p>
            {plan.starts_on} – {plan.ends_on}
          </p>
          {plan.status === "ACTIVE" && <DivisionNavigation id={id} current="plan" />}
          <ClearanceSettings key={id + plan.fee_clearance_policy} examination={{ ...plan, id: plan.examination_id }} />
          <PaperReview plan={plan} />
          <div className="flex flex-wrap gap-2">
            <Activation plan={plan} />

          </div>
        </section>
      )}
    </>
  );
}

function Workspace({ scope, id }) {
  const [selection, select] = useState(""),
    [page, setPage] = useState(1),
    [creating, start] = useState(false);
  const divisions = useLoad(scope, ["divisions"], () => allPages(academicApi.divisions));
  const division = divisions.data?.find((d) => d.id === selection);
  const list = useLoad(
    scope,
    ["list", selection, page],
    () => api.list({ page, limit: 9, ...(selection ? { division_id: selection } : {}) }),
    !id && !creating,
  );
  return (
    <main className="exam-workspace mx-auto max-w-5xl space-y-4 wrap-anywhere">
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="exam-kicker">Exam planning</p>
          <h1>{id ? "Division plan" : creating ? "New division exam" : "Division exams"}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-secondary" to={id ? base : "/examinations"}>
            {id ? "Division exams" : "Examinations"}
          </Link>
          {!id && (
            <Link className="btn-secondary" to="/examinations/templates">
              Exam templates
            </Link>
          )}
        </div>
      </header>
      {id ? (
        <Saved scope={scope} id={id} divisions={divisions} />
      ) : (
        <>
          {!creating && (
            <div className="settings-box flex flex-wrap items-end gap-3">
              <div className="grow min-w-0">
                <Picker
                  label="Division"
                  query={divisions}
                  value={selection}
                  display={(d) => d.name + (d.is_active ? "" : " · Inactive")}
                  onChange={(v) => {
                    select(v);
                    setPage(1);
                    start(false);
                  }}
                />
              </div>
              <button className="btn-primary" disabled={!division?.is_active} onClick={() => start(true)}>
                New division exam
              </button>
            </div>
          )}
          {creating && division ? (
            <Creator scope={scope} division={division} cancel={() => start(false)} />
          ) : (
            <>
              <Notice query={list} />
              {list.data && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {list.data.data.map((p) => (
                      <Link
                        key={p.examination_id}
                        to={base + "/" + p.examination_id}
                        className="settings-box space-y-2"
                      >
                        <p className="exam-kicker">
                          {p.status} · {divisions.data?.find((d) => d.id === p.division_id)?.name}
                        </p>
                        <h2>{p.title}</h2>
                        <p className="text-sm">
                          {p.starts_on} – {p.ends_on}
                        </p>
                        <p>
                          {p.class_count} classes · Template v{p.template_version}
                        </p>
                      </Link>
                    ))}
                  </div>
                  {!list.data.data.length && (
                    <p>No division exams yet. Choose an active division to start.</p>
                  )}
                  <Pagination meta={list.data.meta} page={page} setPage={setPage} />
                </>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
export default function DivisionExams() {
  const { role, roles, user } = useAuth();
  const { id } = useParams();
  if (![role, ...(roles || [])].some((r) => ["admin", "SCHOOL_ADMIN"].includes(r))) return null;
  return <Workspace key={[user?.id, id].join("/")} scope={["division-exams", user?.id]} id={id} />;
}
