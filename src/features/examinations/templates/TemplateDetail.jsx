import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { templatesApi } from "../../../api/examinationTemplates.api";
import Pagination from "../../../components/ui/Pagination";
import { Nominations, Notice } from "./TemplateExaminers";
import { effectiveMax, modes } from "./templateRules";

function Scores({ subject, template, grade, scope }) {
  const [scores, set] = useState({});
  const shared = subject.mode === "SHARED_PAPER";
  const rows = shared ? [subject] : subject.components;
  const complete = rows.every((_, i) => /^\d+(\.\d{1,2})?$/.test(scores[i]));
  const invalid = rows.some(
    (row, i) =>
      scores[i] && (!/^\d+(\.\d{1,2})?$/.test(scores[i]) || Number(scores[i]) > effectiveMax(row, grade)),
  );
  const [ready, settle] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => settle(scores), 350);
    return () => clearTimeout(timer);
  }, [scores]);
  const enabled = complete && !invalid && ready === scores;
  const body = {
    exam_subject_code: subject.code,
    ...(grade ? { grade_level_id: grade } : {}),
    ...(shared
      ? { marks_obtained: Number(scores[0]) }
      : { scores: rows.map((c, i) => ({ subject_id: c.subject_id, marks_obtained: Number(scores[i]) })) }),
  };
  const result = useQuery({
    queryKey: [...scope, "preview", template.id, body],
    queryFn: () => templatesApi.preview(template.template_id, template.version, body),
    enabled,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 text-sm">
      <p className="font-semibold">Try sample marks</p>
      {rows.map((item, i) => (
        <label key={i} className="block">
          {shared ? "Paper" : item.subject_name} · out of {effectiveMax(item, grade)}
          <input
            className="input-field bg-white"
            inputMode="decimal"
            value={scores[i] ?? ""}
            onChange={(e) => set({ ...scores, [i]: e.target.value })}
          />
        </label>
      ))}
      {invalid && <p role="alert">Enter marks from zero to the maximum, using up to two decimal places.</p>}
      {enabled && (
        <>
          <Notice query={result} />
          {result.isSuccess && (
            <output className="block rounded-xl bg-teal-900 p-4 text-white">
              <strong className="text-xl">
                {result.data.percentage.toFixed(2)}% · {result.data.band.code}
              </strong>
              {result.data.points_enabled && <span> · {result.data.band.grade_points} points</span>}
              <span className="block">{result.data.band.label}</span>
              {result.data.band.remarks}
            </output>
          )}
        </>
      )}
    </div>
  );
}

export default function TemplateDetail({ template: t, grades, scope, view, edit, current, canEdit }) {
  const [page, setPage] = useState(1);
  const [grade, select] = useState("");
  const history = useQuery({
    queryKey: [...scope, "history", t.template_id, page],
    queryFn: () => templatesApi.history(t.template_id, page),
    retry: false,
  });
  return (
    <div className="space-y-4">
      <section className="settings-box space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="exam-kicker">
              {t.code} · Version {t.version}
            </p>
            <h2>{t.name}</h2>
          </div>
          {!current ? (
            <button className="btn-secondary" onClick={() => view(null)}>
              Return to latest
            </button>
          ) : (
            canEdit && (
              <button className="btn-primary" onClick={edit}>
                Create new version
              </button>
            )
          )}
        </div>
        <p className="text-sm">
          Grading v{t.configuration_version} · {new Date(t.created_at).toLocaleDateString()} · {t.reason}
        </p>
        <label className="block">
          Preview grade level
          <select className="input-field" value={grade} onChange={(e) => select(e.target.value)}>
            <option value="">Base maxima</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-slate-600">
          Sample scores use this saved version. No learner marks are recorded.
        </p>
      </section>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {t.subjects.map((s) => (
          <section key={s.code} className="settings-box space-y-3">
            <p className="exam-kicker">
              {s.code} · {modes[s.mode][0]}
            </p>
            <h2>{s.name}</h2>
            {s.components.map((c) => (
              <div
                key={c.subject_id}
                className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-sm"
              >
                <span>{c.subject_name}</span>
                <strong>
                  {c.maximum_marks && effectiveMax(c, grade) + " marks"}
                  {c.weight_percentage && " · " + c.weight_percentage + "%"}
                </strong>
              </div>
            ))}
            {[s, ...s.components].flatMap((row) =>
              (row.grade_overrides || []).map((o) => (
                <p key={(row.subject_id || s.code) + o.grade_level_id} className="text-xs text-slate-600">
                  {grades.find((g) => g.id === o.grade_level_id)?.name || o.grade_level_id} ·{" "}
                  {row.subject_name || "Paper"} · {o.maximum_marks} marks
                </p>
              )),
            )}
            <Scores key={grade} subject={s} template={t} grade={grade} scope={scope} />
          </section>
        ))}
      </div>
      {!!t.examiners.length && (
        <section className="settings-box space-y-2">
          <h2>Examiner nominations</h2>
          <Nominations
            rows={t.examiners}
            components={t.subjects.flatMap((s) => s.components)}
            scope={scope}
          />
        </section>
      )}
      <section className="settings-box space-y-2">
        <h2>Version history</h2>
        <Notice query={history} />
        {history.data?.data.map((row) => (
          <button
            className="block min-h-12 w-full rounded-xl bg-slate-50 p-3 text-left text-sm disabled:bg-teal-50"
            key={row.id}
            disabled={row.version === t.version}
            onClick={() => view(row.version)}
          >
            <strong>Version {row.version}</strong> · {new Date(row.created_at).toLocaleDateString()} ·{" "}
            {row.reason}
          </button>
        ))}
        <Pagination page={page} setPage={setPage} meta={history.data?.meta} />
      </section>
    </div>
  );
}
