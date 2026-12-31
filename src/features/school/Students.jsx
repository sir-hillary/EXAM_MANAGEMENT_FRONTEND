import BulkImport from "./BulkImport";
import Alumni from "./Alumni";
import { Guardians } from "./Guardians";
import { useSchoolName } from "../../schoolConfig";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ArrowUpRight, GraduationCap } from "lucide-react";
import "./students.css";
import Tabs from "../../components/ui/Tabs";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Admissions, Plans } from "./Admissions";
import { Directory, Teacher } from "./Directory";
import Promotions from "./Promotions";
import { Consents } from "./Privacy";
import { useSchool } from "./useSchool";

export default function Students({ initialView = "" }) {
  const schoolName = useSchoolName();
  const { role, roles = [], access } = useAuth(),
    assigned = [role, ...roles];
  const admin = assigned.some((r) => ["admin", "SCHOOL_ADMIN"].includes(r));
  const teacher = assigned.some((r) => ["teacher", "TEACHER"].includes(r));
  const parent = assigned.some((r) =>
    ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"].includes(r),
  );
  const grant =
    (teacher || assigned.includes("staff")) &&
    !admin &&
    access?.grants?.some(
      (g) =>
        !g.revoked_at && g.role_code === "admissions_officer" && g.permissions?.includes("admissions.manage"),
    );
  const intake = useSchool("admissions/options", null, !!grant);
  const officer = !!grant && intake.isSuccess && intake.data?.allow_officer_intake === true;
  const views = [
    ...(officer ? ["Admissions", "Guardians"] : []),
    ...(admin ? ["Students", "Admissions", "Guardians", "Bulk import", "Fee plans", "Promotions", "Alumni"] : []),
    ...(teacher ? ["My students"] : []),
    ...(parent ? ["Applications", "Consent"] : []),
  ];
  const [selected, set] = useState(initialView);
  const active = views.includes(selected) ? selected : views[0];
  const query = useSchool("@plans", null, admin || parent || officer);
  const plans = query.data ?? [];
  if (!views.length) return <p role="status">{intake.isFetching ? "Checking intake access…" : "Admissions intake is unavailable. Check with your administrator."}</p>;
  return (
    <div className="student-workspace mx-auto max-w-7xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-navy-900 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-gold">
            <GraduationCap size={18} aria-hidden="true" /> {schoolName}
          </p>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            {admin ? "Students & admissions" : teacher ? "My students" : officer ? "Admissions intake" : "Admissions & consent"}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {admin
              ? "Manage student records, applications and class placements."
              : teacher
                ? "Choose a class to see your students and their critical alerts."
                : officer ? "Manage staged applications and guardian contacts." : "Track applications and manage privacy choices for your children."}
          </p>
        </div>
        {admin && (
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/20"
            to="/academic-admin"
          >
            Academic administration <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        )}
      </header>
      {views.length > 1 && (
        <Tabs
          tabs={views.map((key) => ({ key: key.replaceAll(" ", "-"), label: key }))}
          active={active.replaceAll(" ", "-")}
          onChange={(k) => set(k.replaceAll("-", " "))}
          ariaLabel="Student management"
        />
      )}
      <ErrorMessage error={query.error} />
      {query.isLoading && <p role="status">Loading enrollment plans…</p>}
      <div
        role="tabpanel"
        id={"tabpanel-" + active?.replaceAll(" ", "-")}
        aria-labelledby={views.length > 1 ? "tab-" + active.replaceAll(" ", "-") : undefined}
      >
        {active === "Students" && <Directory plans={plans} onAdmit={() => set("Admissions")} />}
        {active === "Admissions" && <Admissions plans={plans} officer={officer} />}
        {active === "Guardians" && (admin || officer) && <Guardians admin={admin} />}
        {active === "Bulk import" && admin && <BulkImport plans={plans} navigate={set} />}
        {active === "Fee plans" && <Plans plans={plans} />}
        {active === "Promotions" && admin && <Promotions plans={plans} onArchive={() => set("Alumni")} />}
        {active === "Alumni" && admin && <Alumni plans={plans} />}
        {active === "Applications" && <Admissions parent plans={plans} />}
        {active === "Consent" && <Consents />}
        {active === "My students" && <Teacher />}
      </div>
    </div>
  );
}
