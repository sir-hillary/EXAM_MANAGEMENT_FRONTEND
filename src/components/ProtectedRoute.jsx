import { Navigate, useLocation, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import FullPageSpinner from "./ui/FullPageSpinner";

const ProtectedRoute = ({ allowedRoles }) => {
  const { isAuthenticated, isLoading, role, roles } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageSpinner />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const assignedRoles = Array.isArray(roles) ? roles : [role];

  if (allowedRoles && !allowedRoles.some((allowedRole) => assignedRoles.includes(allowedRole))) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
