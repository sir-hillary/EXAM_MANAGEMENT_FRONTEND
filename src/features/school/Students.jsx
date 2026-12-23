import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import Tabs from "../../components/ui/Tabs";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Admissions, Plans } from "./Admissions";
import { Directory, Teacher } from "./Directory";
import Promotions from "./Promotions";
import { Consents } from "./Privacy";
import { useSchool } from "./useSchool";

export default function Students() {
  const { role, roles = [] } = useAuth(),
    assigned = [role, ...roles];
  const admin = assigned.some((r) => ["admin", "SCHOOL_ADMIN"].includes(r));
  const teacher = assigned.some((r) => ["teacher", "TEACHER"].includes(r));
  const parent = assigned.some((r) =>
    ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"].includes(r),
  );
  const views = [
    ...(admin ? ["Students", "Admissions", "Fee plans", "Promotions"] : []),
    ...(teacher ? ["My students"] : []),
    ...(parent ? ["Applications", "Consent"] : []),
  ];
  const [selected, set] = useState("");
  const active = views.includes(selected) ? selected : views[0];
  const query = useSchool("@plans", null, admin || parent);
  const plans = query.data ?? [];
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={admin ? "Students & admissions" : teacher ? "My students" : "Admissions & consent"}
        description={
          admin
            ? "Manage student records, school entry and year-end placements."
            : teacher
              ? "Current classes and critical student alerts."
              : "Manage applications and privacy choices for your children."
        }
        action={
          admin && (
            <Link className="btn-secondary" to="/academic-admin">
              Academic administration
            </Link>
          )
        }
      />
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
        {active === "Students" && <Directory plans={plans} />}
        {active === "Admissions" && <Admissions plans={plans} />}
        {active === "Fee plans" && <Plans plans={plans} />}
        {active === "Promotions" && <Promotions plans={plans} />}
        {active === "Applications" && <Admissions parent plans={plans} />}
        {active === "Consent" && <Consents />}
        {active === "My students" && <Teacher />}
      </div>
    </div>
  );
}
