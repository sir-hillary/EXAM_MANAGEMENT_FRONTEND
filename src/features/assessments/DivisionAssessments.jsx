import DivisionNavigation from "../examinations/DivisionNavigation";
import "../examinations/examWorkspace.css";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { divisionPapers as api } from "../../api/divisionAssessments.api";
import Pagination from "../../components/ui/Pagination";
import { Notice } from "../examinations/templates/TemplateExaminers";
import { paperStatusLabel, paperStatusClasses } from "./assessmentUtils";
import DivisionEntry from "./DivisionEntry";

const base = "/assessments/division";
function Directory({ scope, admin, exam }) {
  const [params, setParams] = useSearchParams();
  const status = ["DRAFT", "REOPENED", "SUBMITTED"].includes(params.get("status")) ? params.get("status") : "";
  const page = /^[1-9]\d{0,4}$/.test(params.get("page")) ? Number(params.get("page")) : 1;
  function select(nextPage, nextStatus = status) {
    const next = new URLSearchParams();
    if (exam) next.set("exam", exam);
    if (nextStatus) next.set("status", nextStatus);
    if (nextPage > 1) next.set("page", nextPage);
    setParams(next, { replace: true });
  }
  const list = useQuery({
    queryKey: [...scope, "list", exam, status, page],
    queryFn: () =>
      api.list({ page, limit: 12, examination_id: exam || undefined, status: status || undefined }),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grow text-sm font-semibold">
          Paper status
          <select
            className="input-field"
            value={status}
            onChange={(e) => {
              select(1, e.target.value);
            }}
          >
            <option value="">All papers</option>
            {["DRAFT", "REOPENED", "SUBMITTED"].map((s) => (
              <option key={s} value={s}>
                {paperStatusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        {exam && (
          <Link className="btn-secondary" to={base}>
            All exams
          </Link>
        )}
      </div>
      <Notice query={list} />
      {list.data?.data.length === 0 && (
        <p className="settings-box">No division papers available for this selection.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.data?.data.map((p) => (
          <Link
            key={p.paper_id}
            className="settings-box space-y-3"
            to={base + "/" + p.paper_id + (params.size ? "?" + params.toString() : "")}
          >
            <div className="flex flex-wrap justify-between gap-2">
              <p className="exam-kicker">{p.class_name}</p>
              <span className={"rounded-full px-3 text-xs py-1 " + paperStatusClasses(p.status)}>
                {paperStatusLabel(p.status)}
              </span>
            </div>
            <h2>
              {p.subject.name} · {p.subject.components.map((c) => c.subject_code).join(" + ")}
            </h2>
            <p className="text-sm">
              {p.title} · /{p.maximum_marks}
            </p>
            {admin && (
              <p>
                {p.teacher_name}
                {!p.examiner_eligible && " · Assignment needs review"}
              </p>
            )}
            <progress
              aria-label="Resolved learners"
              className="w-full accent-teal-600"
              value={p.resolved_count}
              max={p.learner_count || 1}
            />
            <p>
              {p.resolved_count} of {p.learner_count} resolved
            </p>
          </Link>
        ))}
      </div>
      <Pagination meta={list.data?.meta} page={page} setPage={(next) => select(next)} />
    </>
  );
}

function Paper({ scope, id, admin, back }) {
  const query = useQuery({
    queryKey: [...scope, "paper", id],
    queryFn: () => api.get(id),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [generation, reset] = useState(0);
  async function reload() {
    const result = await query.refetch({ throwOnError: true });
    if (result.data) reset((x) => x + 1);
  }
  return (
    <>
      <Notice query={query} />
      {query.isSuccess && (
        <DivisionEntry
          key={generation}
          initial={query.data}
          reload={reload}
          scope={scope}
          admin={admin}
          back={back}
        />
      )}
    </>
  );
}

export default function DivisionAssessments() {
  const { role, roles, user } = useAuth();
  const { paperId } = useParams();
  const [params] = useSearchParams(),
    exam = params.get("exam");
  const access = [role, ...(roles || [])];
  const admin = access.some((r) => ["admin", "SCHOOL_ADMIN"].includes(r));
  if (!admin && !access.some((r) => ["teacher", "TEACHER"].includes(r))) return null;
  const scope = ["division-papers", user?.id, admin];
  return (
    <main
      className="exam-workspace mx-auto max-w-5xl space-y-4 wrap-anywhere"
      key={JSON.stringify([scope, paperId, exam])}
    >
      {paperId ? (
        <Paper
          scope={scope}
          id={paperId}
          admin={admin}
          back={base + (params.size ? "?" + params.toString() : "")}
        />
      ) : (
        <>
          <header className="flex flex-wrap justify-between gap-3">
            <div>
              <p className="exam-kicker">{admin ? "Assessment management" : "My assessments"}</p>
              <h1>Division papers</h1>
            </div>
            <Link className="btn-secondary" to={admin ? "/assessment-management" : "/assessments"}>
              All assessments
            </Link>
          </header>
          {admin && exam && <DivisionNavigation id={exam} current="papers" />}
          <Directory scope={scope} admin={admin} exam={exam} />
        </>
      )}
    </main>
  );
}
