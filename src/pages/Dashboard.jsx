import SetupResume from "../features/settings/SetupResume";
import AdminOverview from "../features/dashboard/AdminOverview";
import TeacherOverview from "../features/dashboard/TeacherOverview";
import { useAuth } from "../context/AuthContext";
import { GUARDIAN, navigationFor } from "../components/layout/navigation";
import { Navigate, Link } from "react-router-dom";

const ADMIN_ROLES = ["admin", "SCHOOL_ADMIN"];
const LEARNER_ROLES = ["learner", "LEARNER"];
const TEACHER_ROLES = ["teacher", "TEACHER"];


const Dashboard = () => {
  const { role, roles = [], access, accessQuery, user } = useAuth();
  const assignedRoles = roles.length > 0 ? roles : role ? [role] : [];
  const hasRole = (aliases) => assignedRoles.some((value) => aliases.includes(value));

  // Admin precedence is preserved for multi-role users.
  if (hasRole(ADMIN_ROLES)) {
    return <><SetupResume /><AdminOverview /></>;
  }
  if (hasRole(LEARNER_ROLES)) {
    return <Navigate to="/my-results" replace />;
  }
  if (hasRole(TEACHER_ROLES)) {
    return <TeacherOverview />;
  }
  if (hasRole(["staff"])) {
    const links = navigationFor(role, roles, access).flatMap(section=>section.items).filter(item=>item.to!=="/dashboard");
    return <section className="space-y-5">
      <header className="rounded-3xl bg-teal-950 p-6 text-white">
        <p className="text-sm text-teal-200">Staff workspace</p>
        <h1 className="text-2xl font-bold">{user.display_name || user.email}</h1>
      </header>
      {accessQuery?.isPending ? <p role="status">Checking responsibilities…</p> :
       accessQuery?.isError ? <button className="btn-secondary" onClick={()=>accessQuery.refetch()}>Retry access check</button> :
       links.length===1 && <p>No work areas assigned. Contact your school administrator.</p>}
      <div className="grid gap-3 sm:grid-cols-2">{links.map(({to,label,icon:Icon})=>
        <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl border bg-white p-5 font-semibold hover:bg-teal-50">
          <Icon className="text-teal-700" />{label}
        </Link>)}</div>
    </section>;
  }
  if (hasRole(GUARDIAN)) {
    return <Navigate to="/family" replace />;
  }

  return <Navigate to="/unauthorized" replace />;
};

export default Dashboard;
