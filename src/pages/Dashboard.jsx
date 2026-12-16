import AdminOverview from "../features/dashboard/AdminOverview";
import TeacherOverview from "../features/dashboard/TeacherOverview";
import { useAuth } from "../context/AuthContext";
import { Navigate } from "react-router-dom";

const ADMIN_ROLES = ["admin", "SCHOOL_ADMIN"];
const LEARNER_ROLES = ["learner", "LEARNER"];
const TEACHER_ROLES = ["teacher", "TEACHER"];
const GUARDIAN_ROLES = ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT_GUARDIAN", "PARENT/GUARDIAN"];

const Dashboard = () => {
  const { role, roles = [] } = useAuth();
  const assignedRoles = roles.length > 0 ? roles : role ? [role] : [];
  const hasRole = (aliases) => assignedRoles.some((value) => aliases.includes(value));

  // Admin precedence is preserved for multi-role users.
  if (hasRole(ADMIN_ROLES)) {
    return <AdminOverview />;
  }
  if (hasRole(LEARNER_ROLES)) {
    return <Navigate to="/my-results" replace />;
  }
  if (hasRole(TEACHER_ROLES)) {
    return <TeacherOverview />;
  }
  if (hasRole(GUARDIAN_ROLES)) {
    return <Navigate to="/my-results" replace />;
  }

  return <Navigate to="/unauthorized" replace />;
};

export default Dashboard;
