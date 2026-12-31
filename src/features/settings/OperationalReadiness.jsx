import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, BookOpen, Users, Wallet, RefreshCw } from "lucide-react";
import { academicApi } from "../../api/academic.api";
import { configurationApi } from "../../api/configuration.api";
import { useAuth } from "../../context/AuthContext";
import { useSchoolName } from "../../schoolConfig";

const areas = {
  installation: ["Installation", Building2],
  academics: ["Academics", BookOpen],
  admissions: ["Admissions", Users],
  finance: ["Finance", Wallet],
};
const calendar = "/settings/setup?step=calendar",
  profile = "/settings/setup?step=profile",
  academic = "/academic-admin",
  fees = "/settings/fee-plans",
  offerings = "/teaching/offerings";
const fixes = {
  identity: ["Review school identity", "/settings/setup?step=identity"],
  active_admin: ["Check administrator access", "/users"],
  profile: ["Add school details", profile],
  localization: ["Review region and currency", profile],
  onboarding_completion: ["Confirm school setup", "/settings/setup?step=review"],
  active_year: ["Activate an academic year", calendar],
  active_term: ["Activate a term", calendar],
  divisions: ["Set up divisions", academic + "?section=divisions"],
  grades: ["Add grades", academic + "?section=grades"],
  classes: ["Add classes", academic + "?section=classes"],
  subject_offerings: ["Assign active subjects", offerings],
  missing_class: ["Add a class", academic + "?section=classes"],
  default_subjects: ["Review required subjects", offerings],
  capacity: ["Review class capacity", academic + "?section=classes"],
  enrollment_targets: ["Check grades and terms", academic],
  missing_plan: ["Add a fee plan", fees],
  empty_plan: ["Review plan subjects", fees],
  fee_plans: ["Review fee plans", fees],
  currency: ["Check KES settings", profile],
  merchant: ["Review M-Pesa configuration", "/settings/setup?step=payments"],
  admission_registration: ["Review registration policy", "/settings"],
  admission_intake: ["Review intake policy", "/settings"],
  admissions: ["Review numbering", "/settings"],
};
function Task({ code }) {
  const [text, to] = fixes[code] ?? [code.replaceAll("_", " "), "/settings"];
  return (
    <Link
      to={to}
      className="flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 text-sm font-semibold text-teal-800"
    >
      {text}
      <span aria-hidden="true">→</span>
    </Link>
  );
}
function EmptyDivisions({ ids, scope }) {
  const names = useQuery({
    queryKey: [...scope, "empty-divisions", ids],
    queryFn: async () => {
      const pending = new Set(ids);
      const found = [];
      for (let page = 1; pending.size; page++) {
        const result = await academicApi.divisions({ page, limit: 50, is_active: true });
        for (const division of result.data) {
          if (pending.delete(division.id)) found.push(division);
        }
        if (!result.data.length || !(page < result.meta?.total_pages)) break;
      }
      return found;
    },
    retry: false,
  });
  return (
    <aside className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-950">
      <h2 className="font-semibold">Divisions without active grades · {ids.length}</h2>
      <p className="mt-1 text-sm">Advisory only. Add or reactivate grades when you start using these divisions.</p>
      {names.isPending && <p role="status">Looking up divisions…</p>}
      {names.data?.map((division) => (
        <Link key={division.id} className="flex min-h-12 items-center font-semibold underline wrap-anywhere"
          to={academic + "?section=grades&division=" + encodeURIComponent(division.id)}>
          Manage grades for {division.name}
        </Link>
      ))}
      {(names.isError || names.data?.length < ids.length) && <>
        <p className="text-sm">Some division names are unavailable.</p>
        <Link className="inline-block py-3 underline" to={academic + "?section=grades"}>Open grade levels</Link>
      </>}
    </aside>
  );
}

function Coverage({ coverage }) {
  const [filter, setFilter] = useState(false);
  const needsReview = (g) =>
    !g.class_count ||
    !g.periods.length ||
    g.periods.some((p) => p.blockers.length || p.classes.some((c) => !c.eligible || !c.available));
  const grades = filter ? coverage.grades.filter(needsReview) : coverage.grades;
  return (
    <section className="settings-box space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Grade and term coverage</h2>
        <button aria-pressed={filter} className="btn-secondary" onClick={() => setFilter(!filter)}>
          {filter ? "Show all grades" : "Needs attention"}
        </button>
      </div>
      <p className="text-sm text-slate-600">
        One class per grade is enough. Capacity is checked from each term’s start and confirmed again at
        enrollment.
      </p>
      {!grades.length && <p>{coverage.grades.length ? "No gaps in this view." : "No active grades yet."}</p>}
      {grades.map((g) => (
        <details key={g.grade_id} className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer py-2 font-semibold wrap-anywhere">
            {g.division_name} · {g.grade_name} · {g.class_count} {g.class_count === 1 ? "class" : "classes"}
            {needsReview(g) && (
              <span className="ml-2 text-sm text-amber-800">Review</span>
            )}
          </summary>
          {!g.class_count && <Task code="missing_class" />}
          {!g.periods.length && <Task code="active_term" />}
          {g.periods.map((p) => (
            <article key={p.term_id} className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
              <h3 className="font-semibold">
                {p.term_name} · {p.placement_date}
              </h3>
              <p className="text-sm">{p.plan_id ? "Fee plan configured" : "No fee plan"}</p>
              {p.classes.map((c) => (
                <div key={c.class_id} className="rounded-lg bg-white p-3 text-sm wrap-anywhere">
                  <strong>{c.class_name}</strong> · {c.offering_count} subjects ·{" "}
                  {c.available ? "Space available" : "At capacity"}
                  {p.plan_id && c.missing_subject_ids.length > 0 && (
                    <Link className="block text-teal-800 underline" to={offerings}>
                      Review subjects · {c.missing_subject_ids.length} missing
                    </Link>
                  )}
                </div>
              ))}
              {p.blockers.map((code) => (
                <Task key={code} code={code} />
              ))}
            </article>
          ))}
        </details>
      ))}
    </section>
  );
}
export default function OperationalReadiness() {
  const { user, role, roles = [role] } = useAuth();
  const name = useSchoolName();
  const enabled = !!user?.id && roles.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value));
  const { data, dataUpdatedAt, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["school-configuration", user?.id, role, "operational"],
    queryFn: configurationApi.operationalReadiness,
    enabled,
    retry: false,
    refetchOnMount: "always",
  });
  if (!enabled) return null;
  if (isPending) return <p role="status">Checking school readiness…</p>;
  if (isError || !data?.coverage || typeof data.launch_ready !== "boolean" || !Array.isArray(data.areas) || !data.areas.some(a => a.required))
    return (
      <div role="alert">
        Unable to check readiness.{" "}
        <button className="btn-secondary" onClick={() => refetch()}>
          Retry checks
        </button>
      </div>
    );
  const required = data.areas.filter((a) => a.required);
  const passed = required.filter((a) => a.ready).length;
  const c = data.coverage;
  const blockers = [...new Set(required.flatMap(area => area.blockers))];
  const merchantBlocked = blockers.includes("merchant");
  return (
    <div className="settings-home mx-auto max-w-5xl space-y-4">
      <header className="settings-banner">
        <p className="wrap-anywhere">{name}</p>
        <h1>Launch readiness</h1>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <strong role="status">
            {isFetching
              ? "Updating checks…"
              : data.launch_ready
                ? "Required checks passed"
                : "Setup needs attention"}
          </strong>
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-bold text-teal-900"
            disabled={isFetching}
            onClick={() => refetch()}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
        <progress
          className="my-2 w-full accent-emerald-400"
          aria-label="Required areas ready"
          value={passed}
          max={required.length || 1}
        />
        <div>
          {passed} of {required.length} required areas ready
        </div>
        <p className="mt-2 text-xs">Last checked {new Date(dataUpdatedAt).toLocaleString()}</p>
      </header>
      {blockers.length > 0 && (
        <section className="settings-box space-y-2">
          <h2>Required before launch · {blockers.length}</h2>
          {merchantBlocked && <p className="text-sm text-amber-900">M-Pesa is optional. Check the saved merchant against the server configuration and resolve incompatible open checkouts before launch.</p>}
          {blockers.map(code => <Task key={code} code={code} />)}
        </section>
      )}
      {!!c.empty_divisions?.length && <EmptyDivisions ids={c.empty_divisions} scope={["school-configuration", user.id, role, dataUpdatedAt]} />}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Divisions", c.division_count],
          ["Grades", c.grades.length],
          ["Classes", c.class_count],
          ["Fee plans", c.required_plans - c.missing_plans + " / " + c.required_plans],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
            <strong className="block text-xl">{value}</strong>
            {label}
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.areas.map((a) => {
          const [title, Icon] = areas[a.area] ?? [a.area, Building2];
          return (
            <section key={a.area} className="settings-box space-y-2">
              <h2 className="flex items-center gap-2">
                <Icon size={20} aria-hidden="true" />
                {title}
              </h2>
              <p className={a.ready ? "text-teal-800" : "text-amber-800"}>
                {a.required ? "Required" : "Optional"} · {a.ready ? "Ready" : a.required ? "See required steps" : "Needs review"}
              </p>
              {a.blockers.filter(code => !blockers.includes(code)).map((code) => (
                <Task key={code} code={code} />
              ))}
            </section>
          );
        })}
      </div>
      <Coverage coverage={c} />
      <section className="settings-box space-y-2">
        <h2>Admissions policy</h2>
        {data.policy && (
          <p className="text-sm">
            Workflow · {data.policy.workflow} · Initial payment · {data.policy.initial_payment} · Residence ·{" "}
            {data.policy.residence}
          </p>
        )}
        {data.defaulted_policies.length > 0 && (
          <p className="text-sm text-slate-600">
            Using defaults for{" "}
            {data.defaulted_policies
              .map(
                (k) =>
                  ({
                    admissions: "numbering",
                    admission_intake: "intake",
                    admission_registration: "registration",
                  })[k] ?? k,
              )
              .join(", ")}
            .
          </p>
        )}
        <Link className="inline-block py-2 font-semibold text-teal-800" to="/settings">
          School settings →
        </Link>
      </section>
      <p className="text-sm text-slate-600">
        These checks cover school configuration. Ask your operator to run strict installation verification before launch. Verify staffing, backups and live payments separately.
      </p>
    </div>
  );
}
