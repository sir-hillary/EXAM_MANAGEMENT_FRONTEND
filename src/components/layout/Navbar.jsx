import { useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Menu, ChevronDown, LogOut, KeyRound,
  GraduationCap, Shield, UserCircle, Bell,
} from "lucide-react";
import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { communicationsApi } from "../../api";
import { useAuth } from "../../context/AuthContext";
import { ChangePasswordModal } from "../ui/ChangePasswordModal";

// ── Route label map — covers all existing + new routes ───────────────────────
const ROUTE_LABELS = {
  "/dashboard":        "Dashboard",
  "/students": "Students & admissions",
  "/finance": "Finance",
  "/academic-admin":   "Academic administration",
  "/teaching":         "Teaching & staff",
  "/examinations":     "Examination management",
  "/teaching/teachers":"Teachers",
  "/teaching/subjects":"Subjects",
  "/teaching/offerings":"Offerings & assignments",
  "/result-review":    "Result review",
  "/assessments":      "My assessments",
  "/assessment-management": "Assessment management",
  "/my-results":       "My results",
  "/attendance":       "Attendance",
  "/communications":  "Communications",
  "/notifications":    "Notifications",
  "/scheduling":       "Scheduling",
};

// Derive a readable page label from the current pathname
const getPageLabel = (pathname) => {
  // Exact match first
  if (ROUTE_LABELS[pathname]) return ROUTE_LABELS[pathname];
  if (pathname.startsWith("/assessments/examinations/")) return "Paper assessment";

  // Segment match — handles /classes/:id/timetable, /exam-fees/:id etc.
  const segments = pathname.split("/").filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i--) {
    const key = `/${segments[i]}`;
    if (ROUTE_LABELS[key]) return ROUTE_LABELS[key];
  }

  // Fallback: capitalise the last meaningful path segment
  const last = segments[segments.length - 1];
  if (last && !/^\d+$/.test(last)) {
    return last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  return "Dashboard";
};

const ROLE_CONFIG = {
  admin: {
    label: "Administrator",
    bg: "#fce7f3",
    color: "#9d174d",
  },
  SCHOOL_ADMIN: {
    label: "Administrator",
    bg: "#fce7f3",
    color: "#9d174d",
  },
  teacher: {
    label: "Teacher",
    bg: "#f0fdf4",
    color: "#15803d",
  },
  TEACHER: {
    label: "Teacher",
    bg: "#f0fdf4",
    color: "#15803d",
  },
  learner: {
    label: "Learner",
    bg: "#eff6ff",
    color: "#1d4ed8",
  },
  LEARNER: {
    label: "Learner",
    bg: "#eff6ff",
    color: "#1d4ed8",
  },
  parent: {
    label: "Parent/guardian",
    bg: "#f0fdfa",
    color: "#0f766e",
  },
  "PARENT/GUARDIAN": {
    label: "Parent/guardian",
    bg: "#f0fdfa",
    color: "#0f766e",
  },
};

const resolveBadge = (user) => {
  const key = user?.role || "user";
  return (
    ROLE_CONFIG[key] || {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      bg:    "#f1f5f9",
      color: "#475569",
    }
  );
};

// Initials from email or display_name
const initials = (user) => {
  if (user?.display_name) {
    const parts = user.display_name.trim().split(/\s+/);
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
  }
  const local = user?.email?.split("@")[0] ?? "";
  const parts = local.split(/[._-]/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "??";
};

// Short display name — first name or email local part
const shortName = (user) => {
  if (user?.display_name) return user.display_name.split(" ")[0];
  return user?.email?.split("@")[0] ?? "";
};

function NotificationBellInner() {
  const unreadQuery = useQuery({
    queryKey: ["communications", "unread-count"],
    queryFn: () => communicationsApi.unreadCount(),
  });
  const unreadCount = unreadQuery.data?.data?.unread_count ?? 0;
  return (
    <Link
      to="/notifications"
      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      className="relative flex min-h-9 min-w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-navy-900 transition-colors"
    >
      <Bell size={18} aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 py-px text-[10px] font-bold text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}

function NotificationBell({ enabled }) {
  const queryClient = useContext(QueryClientContext);
  if (!queryClient || !enabled) return null;
  return <NotificationBellInner />;
}

// ── Navbar ────────────────────────────────────────────────────────────────────
const Navbar = ({ onMenuClick, sidebarOpen = false }) => {
  const { user, role, roles = [], logout } = useAuth();
  const navigate             = useNavigate();
  const location             = useLocation();

  const [dropdownLocationKey, setDropdownLocationKey] = useState(null);
  const [changePasswordOpen,  setChangePasswordOpen]  = useState(false);

  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const pageLabel   = getPageLabel(location.pathname);
  const badge       = resolveBadge(user);
  const avatarInit  = initials(user);
  const name        = shortName(user);
  const dropdownOpen = dropdownLocationKey === location.key;

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownLocationKey(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setDropdownLocationKey(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dropdownOpen]);

  const handleLogout = () => {
    setDropdownLocationKey(null);
    logout();
    navigate("/login", { replace: true });
  };

  const handleChangePassword = () => {
    setDropdownLocationKey(null);
    setChangePasswordOpen(true);
  };

  return (
    <>
      <header className="h-14 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-40 flex items-center justify-between px-4 sm:px-5">

        {/* ── Left: hamburger (mobile) + breadcrumb ──────────────── */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onMenuClick}
            className="md:hidden flex items-center justify-center min-h-9 min-w-9 rounded-lg text-slate-600 hover:text-navy-900 hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Open sidebar"
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
          >
            <Menu size={18} />
          </button>

          {/* Breadcrumb — hidden on very small screens */}
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 min-w-0">
            <span className="text-xs text-gray-400 shrink-0">MOA</span>
            <span aria-hidden="true" className="text-gray-300 text-xs shrink-0">/</span>
            <span aria-current="page" className="text-sm font-semibold text-navy-950 truncate">
              {pageLabel}
            </span>
          </nav>

          {/* Mobile: just the page name */}
          <span className="sm:hidden text-sm font-semibold text-navy-950 truncate">
            {pageLabel}
          </span>
        </div>

        {/* ── Right: notifications shortcut + user chip ─────────── */}
        <div className="flex shrink-0 items-center gap-1.5">
        <NotificationBell
          enabled={!roles.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value)) && role !== "admin" && role !== "SCHOOL_ADMIN"}
        />
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            ref={triggerRef}
            onClick={() => setDropdownLocationKey(dropdownOpen ? null : location.key)}
            aria-haspopup="menu"
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 transition-colors"
            aria-label="User menu"
            aria-expanded={dropdownOpen}
          >
            {/* Avatar circle */}
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 bg-navy-800 text-gold">
              {avatarInit}
            </div>

            {/* Name — hidden on small screens */}
            <span className="hidden sm:inline text-sm font-semibold text-gray-800 max-w-[120px] truncate">
              {name}
            </span>

            {/* Role / designation badge */}
            <span
              className="hidden sm:inline text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
              style={{ background: badge.bg, color: badge.color }}
            >
              {badge.label}
            </span>

            <ChevronDown
              size={13}
              className={`text-gray-400 transition-transform duration-150 shrink-0 ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* ── Dropdown ──────────────────────────────────────────── */}
          {dropdownOpen && (
            <div role="menu" aria-label="Account" className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden z-50">

              {/* User info header */}
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 bg-navy-800 text-gold">
                    {avatarInit}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">
                      {user?.display_name || name}
                    </p>
                    <p className="text-xs text-gray-400 truncate">{user?.email}</p>
                  </div>
                </div>

                {/* Badge inside dropdown */}
                <div className="mt-2.5">
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
                    style={{ background: badge.bg, color: badge.color }}
                  >
                    {/* Icon per role */}
                    {roles.includes("admin") || roles.includes("SCHOOL_ADMIN")
                      ? <Shield size={11} />
                      : roles.includes("teacher") || roles.includes("TEACHER")
                      ? <GraduationCap size={11} />
                      : <UserCircle size={11} />
                    }
                    {badge.label}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="py-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleChangePassword}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                >
                  <KeyRound size={14} className="text-gray-400 shrink-0" />
                  Change password
                </button>
              </div>

              {/* Divider + logout */}
              <div className="border-t border-gray-100 py-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors text-left"
                >
                  <LogOut size={14} className="shrink-0" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </header>

      {/* Change password modal — wired to existing endpoint */}
      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </>
  );
};

export default Navbar;