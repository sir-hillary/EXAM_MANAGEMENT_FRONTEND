import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronRight, Palette } from "lucide-react";
import { academicApi } from "../../api/academic.api";
import { configurationApi as api } from "../../api/configuration.api";
import Pagination from "../../components/ui/Pagination";
import DivisionExamEditor, { ReportSample } from "./DivisionExamEditor";

function Notice({ query }) {
  if (query.isError)
    return (
      <p role="alert">
        {query.error.message}{" "}
        <button className="btn-secondary" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    );
  if (query.isPending) return <p role="status">Loading…</p>;
  return null;
}

function Calculator({ config }) {
  const [marks, setMarks] = useState("");
  const [max, setMax] = useState("");
  const valid = (s) => /^\d+(\.\d{1,2})?$/.test(s) && Number(s) <= 99999999.99;
  const error =
    marks && max && (!valid(marks) || !valid(max) || Number(max) <= 0 || Number(marks) > Number(max));
  const pair = marks && max && !error ? marks + "/" + max : "";
  const [ready, setReady] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setReady(pair), 350);
    return () => clearTimeout(timer);
  }, [pair]);
  const query = useQuery({
    queryKey: ["division-grade-preview", config.id, pair],
    enabled: !!pair && pair === ready,
    queryFn: () =>
      api.gradeMarks(config.division_id, {
        version: config.version,
        marks_obtained: Number(marks),
        maximum_marks: Number(max),
      }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  return (
    <section className="settings-box space-y-3">
      <h2>Marks calculator</h2>
      <p className="text-sm text-slate-600">
        Preview version {config.version} without saving learner marks. Grades use the exact ratio before
        rounding.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Marks earned
          <input
            className="input-field"
            inputMode="decimal"
            value={marks}
            placeholder="21"
            onChange={(e) => setMarks(e.target.value)}
          />
        </label>
        <label>
          Out of
          <input
            className="input-field"
            inputMode="decimal"
            value={max}
            placeholder="30"
            onChange={(e) => setMax(e.target.value)}
          />
        </label>
      </div>
      {error && (
        <p role="alert">
          Use up to two decimals. The maximum must be positive and marks must be between zero and the maximum.
        </p>
      )}
      {pair && pair === ready && (
        <>
          <Notice query={query} />
          {query.isSuccess && (
            <output className="block rounded-xl bg-teal-50 p-4 text-teal-950">
              <strong className="text-xl">
                {query.data.percentage.toFixed(2)}% · {query.data.band.code}
              </strong>
              {query.data.points_enabled && <p>{query.data.band.grade_points} points</p>}
              <p className="wrap-anywhere">{query.data.band.label}</p>
              <p className="wrap-anywhere">{query.data.band.remarks}</p>
            </output>
          )}
        </>
      )}
    </section>
  );
}

function HistoryList({ scope, id, view }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [...scope, "division-history", id, page],
    queryFn: () => api.divisionVersions(id, page),
  });
  if (!query.isSuccess) return <Notice query={query} />;
  return (
    <section className="settings-box space-y-3">
      <h2>Version history</h2>
      {query.data.data.map((v) => (
        <button
          key={v.id}
          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"
          onClick={() => view(v.version)}
        >
          <span
            className="size-7 shrink-0 rounded-full border"
            style={{ backgroundColor: v.primary_color }}
          />
          <span className="min-w-0 flex-1 wrap-anywhere">
            <strong>Version {v.version}</strong> · {new Date(v.created_at).toLocaleDateString()}
            <span className="block text-sm">{v.reason}</span>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
      <Pagination page={page} setPage={setPage} meta={query.data.meta} />
    </section>
  );
}

function useCurrent(scope, id) {
  return useQuery({
    queryKey: [...scope, "division-exam", id],
    queryFn: () => api.divisionExam(id),
    retry: false,
  });
}

function Detail({ scope, id, back }) {
  const [editor, edit] = useState(null);
  const [version, view] = useState(null);
  const current = useCurrent(scope, id);
  const historical = useQuery({
    queryKey: [...scope, "division-version", id, version],
    queryFn: () => api.divisionVersion(id, version),
    enabled: version != null,
    retry: false,
  });
  const query = version != null ? historical : current;
  const config = query.data?.configuration;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={back}>
          ← All divisions
        </button>
        {version != null && (
          <button className="btn-secondary" onClick={() => view(null)}>
            Return to current
          </button>
        )}
      </div>
      <Notice query={query} />
      {query.isSuccess && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{config?.division_name || query.data.division.name}</h2>
              <p className="text-sm">
                {version != null
                  ? "History · Read only · "
                  : !query.data.division.is_active
                    ? "Inactive · Read only · "
                    : ""}
                {config ? "Version " + config.version : "Not configured"}
              </p>
            </div>
            {version == null && query.data.division.is_active && (
              <button className="btn-primary" onClick={() => edit(query.data)}>
                {config ? "Edit settings" : "Configure division"}
              </button>
            )}
          </div>
          {config && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <ReportSample config={config} name={config.division_name} />
                <div className="settings-box space-y-2 text-sm">
                  <h2>{config.level.replaceAll("_", " ")}</h2>
                  <p>
                    Primary · {config.primary_color}{" "}
                    {config.accent_color && " · Accent · " + config.accent_color}
                  </p>
                  <p className="wrap-anywhere">{config.reason}</p>
                  <p className="text-xs text-slate-600">{new Date(config.created_at).toLocaleString()}</p>
                </div>
                {!!config.bands.length && <Calculator key={config.id} config={config} />}
              </div>
              <div className="min-w-0 space-y-4">
                <section className="settings-box space-y-3">
                  <h2>{config.bands.length ? "Grading bands" : "Branding only"}</h2>
                  {!config.bands.length && <p>Exam grading is deferred for this level.</p>}
                  {[...config.bands].reverse().map((b) => (
                    <div key={b.code} className="border-t border-slate-200 pt-3 text-sm wrap-anywhere">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="rounded-lg bg-teal-50 px-3 py-2 text-teal-900">{b.code}</strong>
                        <span>
                          {b.minimum_percentage}% to {b.maximum_percentage === 100 ? "" : "below "}
                          {b.maximum_percentage}%
                        </span>
                        {config.points_enabled && <strong className="ml-auto">{b.grade_points} pts</strong>}
                      </div>
                      {b.label && <p className="mt-2 font-medium">{b.label}</p>}
                      {b.remarks && <p>{b.remarks}</p>}
                    </div>
                  ))}
                </section>
                <HistoryList scope={scope} id={id} view={view} />
              </div>
            </div>
          )}
        </>
      )}
      {editor && <DivisionExamEditor snapshot={editor} scope={scope} close={() => edit(null)} />}
    </div>
  );
}

function DivisionCard({ scope, division, open }) {
  const query = useCurrent(scope, division.id);
  const config = query.data?.configuration;
  return (
    <button className="settings-box overflow-hidden text-left hover:border-teal-600" onClick={open}>
      <span className="mb-4 flex h-2 overflow-hidden rounded-full bg-slate-100">
        <span className="flex-1" style={{ backgroundColor: config?.primary_color }} />
        {config?.accent_color && <span className="w-1/4" style={{ backgroundColor: config.accent_color }} />}
      </span>
      <span className="flex items-center gap-2">
        <strong className="flex-1 wrap-anywhere">{division.name}</strong>
        <ChevronRight size={18} />
      </span>
      <span className="mt-2 block text-sm text-slate-600">
        {!division.is_active && "Inactive · "}
        {query.isError
          ? "Open to retry"
          : query.isPending
            ? "Loading…"
            : config
              ? config.level.replaceAll("_", " ") + " · v" + config.version
              : "Not configured"}
      </span>
      {config && (
        <span className="mt-2 block text-sm font-medium text-teal-800">
          {config.bands.length
            ? config.bands.length + " bands" + (config.points_enabled ? " · Points enabled" : "")
            : "Branding only"}
        </span>
      )}
    </button>
  );
}

export default function DivisionExams({ scope }) {
  const [page, setPage] = useState(1);
  const [selected, select] = useState(null);
  const query = useQuery({
    queryKey: [...scope, "division-directory", page],
    queryFn: () => academicApi.divisions({ page, limit: 6 }),
  });
  if (selected) return <Detail scope={scope} id={selected} back={() => select(null)} />;
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Palette className="shrink-0 text-teal-800" />
        <div>
          <h2 className="font-semibold">Division branding and grading</h2>
          <p className="text-sm text-slate-600">
            Choose a division to set report colours, define grading bands and preview marks. Saved versions do
            not change published results.
          </p>
        </div>
      </div>
      <Notice query={query} />
      {query.isSuccess && (
        <>
          {!query.data.data.length && (
            <Link className="btn-secondary" to="/academic-admin">
              Set up academic divisions
            </Link>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.data.map((d) => (
              <DivisionCard key={d.id} scope={scope} division={d} open={() => select(d.id)} />
            ))}
          </div>
          <Pagination page={page} setPage={setPage} meta={query.data.meta} />
        </>
      )}
    </div>
  );
}
