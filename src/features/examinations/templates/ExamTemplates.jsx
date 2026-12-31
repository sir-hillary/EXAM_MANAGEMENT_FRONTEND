import "../examWorkspace.css";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Layers, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import { academicApi } from "../../../api/academic.api";
import { configurationApi } from "../../../api/configuration.api";
import { templatesApi, allPages } from "../../../api/examinationTemplates.api";
import Pagination from "../../../components/ui/Pagination";
import { Notice } from "./TemplateExaminers";
import TemplateEditor from "./TemplateEditor";
import TemplateDetail from "./TemplateDetail";

function Library({ scope, division, editing, setEditing }) {
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [id, open] = useState("");
  const [version, view] = useState(null);
  const settings = useQuery({
    queryKey: [...scope, "config"],
    queryFn: () => configurationApi.divisionExam(division.id),
    retry: false,
    staleTime: 0,
  });
  const config = settings.data?.configuration;
  const grades = useQuery({
    queryKey: [...scope, "grades"],
    queryFn: () => allPages((p) => academicApi.grades(division.id, p)),
    retry: false,
  });
  const list = useQuery({
    queryKey: [...scope, "list", page],
    queryFn: () => templatesApi.list(division.id, page),
    enabled: !id && !editing,
    retry: false,
  });
  const detail = useQuery({
    queryKey: [...scope, "detail", id, version],
    queryFn: () => (version ? templatesApi.version(id, version) : templatesApi.latest(id)),
    enabled: !!id && !editing,
    retry: false,
    staleTime: 0,
  });
  const canEdit =
    settings.isSuccess && grades.isSuccess && settings.data.division.is_active && config?.bands?.length > 0;
  function leave() {
    setEditing(null);
  }
  async function saved(row) {
    await Promise.all(
      ["list", "detail", "history"].map((key) => cache.invalidateQueries({ queryKey: [...scope, key] })),
    );
    cache.setQueryData([...scope, "detail", row.template_id, null], row);
    view(null);
    open(row.template_id);
    leave();
    toast.success("Template saved · v" + row.version);
  }
  if (editing)
    return (
      <TemplateEditor
        {...editing}
        scope={scope}
        close={leave}
        saved={saved}
        reload={() => {
          cache.invalidateQueries({ queryKey: scope });
          leave();
        }}
      />
    );
  function start(source) {
    setEditing({ source, config, grades: grades.data.filter((g) => g.is_active) });
  }
  return (
    <>
      <div
        className="settings-box space-y-3"
        style={{ borderTop: "5px solid " + (config?.primary_color || "#0f766e") }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>{division.name}</h2>
            {config && (
              <p className="text-sm text-slate-600">
                {config.level.replaceAll("_", " ")} · Current grading v{config.version}
              </p>
            )}
          </div>
          {id ? (
            <button
              className="btn-secondary"
              onClick={() => {
                open("");
                view(null);
              }}
            >
              ← Template library
            </button>
          ) : (
            canEdit && (
              <button className="btn-primary" onClick={() => start(null)}>
                New template
              </button>
            )
          )}
        </div>
        <Notice query={settings} />
        <Notice query={grades} />
        {settings.isSuccess &&
          (!settings.data.division.is_active ? (
            <p>Inactive division · Read only</p>
          ) : !config ? (
            <Link className="text-teal-800 underline" to="/settings">
              Configure Division exams in School settings first
            </Link>
          ) : !config.bands.length ? (
            <p>This level supports branding only.</p>
          ) : null)}
      </div>
      {id ? (
        <>
          <Notice query={detail} />
          {detail.isSuccess && grades.isSuccess && (
            <TemplateDetail
              key={detail.data.id}
              template={detail.data}
              grades={grades.data}
              scope={scope}
              current={!version}
              view={view}
              canEdit={canEdit}
              edit={() => start(detail.data)}
            />
          )}
        </>
      ) : (
        <>
          <Notice query={list} />
          {list.isSuccess && (
            <>
              {!list.data.data.length && (
                <div className="settings-box py-8 text-center">
                  <Layers className="mx-auto mb-3 text-teal-700" />
                  <h2>No templates yet</h2>
                  <p className="text-sm">
                    Group teaching subjects into reusable exam papers for this division.
                  </p>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.data.data.map((t) => (
                  <button
                    key={t.id}
                    className="settings-box space-y-2 text-left hover:border-teal-700"
                    onClick={() => open(t.template_id)}
                  >
                    <span className="flex h-1.5 overflow-hidden rounded-full bg-teal-700">
                      <span className="flex-1" style={{ backgroundColor: config?.primary_color }} />
                      {config?.accent_color && (
                        <span className="w-1/4" style={{ backgroundColor: config.accent_color }} />
                      )}
                    </span>
                    <span className="exam-kicker">
                      {t.code} · v{t.version}
                    </span>
                    <span className="flex items-center justify-between gap-2 font-bold">
                      {t.name}
                      <ChevronRight size={17} />
                    </span>
                    <span className="block text-sm">
                      {t.subject_count} exam subjects · {t.examiner_count} nominations
                    </span>
                    <span className="block text-xs text-slate-600">
                      Grading v{t.configuration_version} · {new Date(t.created_at).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
              <Pagination meta={list.data.meta} page={page} setPage={setPage} />
            </>
          )}
        </>
      )}
    </>
  );
}

export default function ExamTemplates() {
  const { role, roles, user } = useAuth();
  const admin = [role, ...(roles || [])].some((r) => ["admin", "SCHOOL_ADMIN"].includes(r));
  const [selection, select] = useState("");
  const [editing, setEditing] = useState(null);
  const scope = ["exam-templates", user?.id];
  const divisions = useQuery({
    queryKey: [...scope, "divisions"],
    queryFn: () => allPages(academicApi.divisions),
    enabled: admin,
    retry: false,
  });
  if (!admin) return null;
  const division = divisions.data?.find((d) => d.id === selection);
  return (
    <main className="exam-workspace mx-auto max-w-5xl space-y-4 wrap-anywhere">
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="exam-kicker">Exam planning</p>
          <h1>Examination templates</h1>
        </div>
        {!editing && (
          <Link to="/examinations" className="btn-secondary">
            Examinations
          </Link>
        )}
      </header>
      <Notice query={divisions} />
      {divisions.data && (
        <label className="block text-sm font-semibold">
          Division
          <select
            className="input-field bg-white"
            disabled={!!editing}
            value={selection}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a division</option>
            {divisions.data.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {!d.is_active ? " · Inactive" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {division ? (
        <Library
          key={division.id}
          scope={[...scope, division.id]}
          division={division}
          editing={editing}
          setEditing={setEditing}
        />
      ) : (
        divisions.isSuccess && (
          <div className="grid gap-3 sm:grid-cols-2">
            {!divisions.data.length && <Link to="/academic-admin">Set up academic divisions</Link>}
            {divisions.data.map((d) => (
              <button
                className="settings-box flex items-center justify-between text-left"
                key={d.id}
                onClick={() => select(d.id)}
              >
                <strong>{d.name}</strong>
                <span className="text-sm text-slate-500">{d.is_active ? d.code : "Inactive"}</span>
              </button>
            ))}
          </div>
        )
      )}
    </main>
  );
}
