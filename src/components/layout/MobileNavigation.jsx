import { LayoutGrid } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { navigationFor } from "./navigation";

const labels = {
  "/hr":"Staff", "/payroll":"Payroll", "/readiness":"Review", "/account":"Account",
  "/family": "Home",
  "/dashboard": "Home",
  "/students": "Students",
  "/finance": "Finance",
  "/attendance": "Attendance",
  "/scheduling": "Timetable",
  "/assessments": "Assess",
  "/my-results": "Results",
  "/communications": "News",
};
const button =
  "flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600";
const pill = "flex h-7 w-12 items-center justify-center rounded-full transition-colors ";

export default function MobileNavigation({ open, onOpen, triggerRef }) {
  const { access, role, roles } = useAuth();
  const { pathname } = useLocation();
  const items = navigationFor(role, roles, access).flatMap((section) => section.items);
  const paths = new Map(items.map((item) => [item.to, item]));
  const priority = role === "staff" ? [...paths.keys()].slice(0,4) : paths.has("/finance") && !paths.has("/assessments")
    ? ["/dashboard", "/students", "/finance", "/attendance"]
    : paths.has("/assessments")
      ? ["/dashboard", "/attendance", "/scheduling", "/assessments"]
      : paths.has("/family")
        ? ["/family", "/my-results", "/attendance", "/communications"]
        : ["/my-results", "/students", "/attendance", "/communications"];
  const tabs = priority.map((to) => paths.get(to)).filter(Boolean);
  const moreActive = open || !tabs.some(({ to }) => pathname === to || pathname.startsWith(to + "/"));
  return (
    <nav
      aria-label="Quick navigation"
      className="mobile-tabs flex shrink-0 items-start border-t border-slate-200 bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.04)] md:hidden"
    >
      {tabs.map(({ to, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => button + (isActive ? " text-teal-800" : " text-slate-600")}
        >
          {({ isActive }) => (
            <>
              <span className={pill + (isActive ? "bg-teal-100" : "")}>
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="max-w-full truncate">{labels[to]}</span>
            </>
          )}
        </NavLink>
      ))}
      <button
        ref={triggerRef}
        type="button"
        onClick={onOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="app-sidebar"
        className={button + (moreActive ? " text-teal-800" : " text-slate-600")}
      >
        <span className={pill + (moreActive ? "bg-teal-100" : "")}>
          <LayoutGrid size={20} aria-hidden="true" />
        </span>
        More
      </button>
    </nav>
  );
}
