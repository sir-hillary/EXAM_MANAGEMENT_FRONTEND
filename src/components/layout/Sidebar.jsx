import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Wallet,
  UsersRound,
  School,
  BookOpen,
  ClipboardList,
  FileCheck2,
  ClipboardCheck,
  CalendarCheck,
  CalendarClock,
  Link2,
  X,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Bell,
} from "lucide-react";
import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { useAuth } from "../../context/AuthContext";
import { communicationsApi } from "../../api";

// Unread badge inner component: only mounted when a QueryClientProvider
// is present (some isolated component tests render the Sidebar bare).
function UnreadBadgeInner({ collapsed }) {
  const unreadQuery = useQuery({
    queryKey: ["communications", "unread-count"],
    queryFn: () => communicationsApi.unreadCount(),
  });
  const unreadCount = unreadQuery.data?.data?.unread_count ?? 0;
  if (unreadCount <= 0) return null;
  return (
    <>
      <span className="sr-only">({unreadCount} unread)</span>
      <span
        className={`ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white ${collapsed ? "md:hidden" : ""}`}
      >
        {unreadCount > 99 ? "99+" : unreadCount}
      </span>
      <span
        aria-hidden
        className={`absolute right-1 top-1 h-2 w-2 rounded-full bg-red-600 ${collapsed ? "md:block" : "hidden"}`}
      />
    </>
  );
}

function UnreadBadge({ collapsed, enabled }) {
  const queryClient = useContext(QueryClientContext);
  if (!queryClient || !enabled) return null;
  return <UnreadBadgeInner collapsed={collapsed} />;
}

const ADMIN = ["admin", "SCHOOL_ADMIN"];
const TEACHER = ["teacher", "TEACHER"];
const LEARNER = ["learner", "LEARNER"];
const GUARDIAN = ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"];

const navSections = [
  {
    label: "Workspace",
    roles: [...ADMIN, ...TEACHER],
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: [...ADMIN, ...TEACHER] },
      { to: "/students", label: "My students", icon: UsersRound, roles: TEACHER },
      { to: "/assessments", label: "My assessments", icon: ClipboardCheck, roles: TEACHER },
    ],
  },
  {
    label: "School Management",
    roles: ADMIN,
    items: [
      { to: "/students", label: "Students & admissions", icon: UsersRound, roles: ADMIN },
      { to: "/finance", label: "Finance", icon: Wallet, roles: ADMIN },
      { to: "/academic-admin", label: "Academic administration", icon: School, roles: ADMIN },
      { to: "/teaching", label: "Teaching & staff", icon: Link2, roles: ADMIN },
    ],
  },
  {
    label: "Examinations & Results",
    roles: ADMIN,
    items: [
      { to: "/examinations", label: "Examinations", icon: FileCheck2, roles: ADMIN },
      { to: "/assessment-management", label: "Assessment management", icon: ClipboardCheck, roles: ADMIN },
      { to: "/result-review", label: "Result review", icon: ClipboardList, roles: ADMIN },
    ],
  },
  {
    label: "Daily Operations",
    roles: ADMIN,
    items: [
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: ADMIN },
      { to: "/scheduling", label: "Scheduling", icon: CalendarClock, roles: ADMIN },
      { to: "/communications", label: "Communications", icon: Megaphone, roles: ADMIN },
    ],
  },
  {
    label: "Teaching & Results",
    roles: TEACHER,
    items: [
      { to: "/result-review", label: "Assigned results", icon: ClipboardList, roles: TEACHER },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: TEACHER },
      { to: "/scheduling", label: "Scheduling", icon: CalendarClock, roles: TEACHER },
    ],
  },
  {
    label: "My Workspace",
    roles: LEARNER,
    items: [
      { to: "/my-results", label: "My results", icon: BookOpen, roles: LEARNER },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: LEARNER },
    ],
  },
  {
    label: "Family Workspace",
    roles: GUARDIAN,
    items: [
      { to: "/students", label: "Admissions & consent", icon: UsersRound, roles: GUARDIAN },
      { to: "/my-results", label: "Linked learner results", icon: BookOpen, roles: GUARDIAN },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: GUARDIAN },
    ],
  },
  {
    label: "Communications",
    roles: [...TEACHER, ...LEARNER, ...GUARDIAN],
    items: [
      { to: "/communications", label: "Communications", icon: Megaphone, roles: [...TEACHER, ...LEARNER, ...GUARDIAN] },
      { to: "/notifications", label: "Notifications", icon: Bell, showUnreadBadge: true, roles: [...TEACHER, ...LEARNER, ...GUARDIAN] },
    ],
  },
];

// Role display labels
const ROLE_LABELS = {
  admin: "Administrator",
  SCHOOL_ADMIN: "Administrator",
  teacher: "Teacher",
  TEACHER: "Teacher",
  learner: "Learner",
  LEARNER: "Learner",
  parent: "Parent/guardian",
  "PARENT/GUARDIAN": "Parent/guardian",
};

// Initials from email or display_name
const initials = (user) => {
  if (user?.display_name) {
    const parts = user.display_name.trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("");
  }
  const local = user?.email?.split("@")[0] ?? "";
  const parts = local.split(/[._-]/);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "??"
  );
};

const shortName = (user) => {
  if (user?.display_name) return user.display_name.split(" ")[0];
  return user?.email?.split("@")[0] ?? "";
};

// ── Tooltip wrapper — shown on collapsed icons ────────────────────────────────
const Tooltip = ({ label, children }) => (
  <div className="relative group/tip">
    {children}
    <div
      className="
      pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3
      px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white whitespace-nowrap
      opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 z-50 bg-navy-800
    "
    >
      {label}
      {/* Arrow */}
      <div
        className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-navy-800"
      />
    </div>
  </div>
);

// ── Main Sidebar ──────────────────────────────────────────────────────────────
const Sidebar = ({ open, onClose, collapsed, onCollapsedChange }) => {
  const { role, roles = [], user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = roles.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value)) || role === "admin" || role === "SCHOOL_ADMIN";

  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Mobile drawer: Escape closes, body scroll locks, focus moves to the
  // close button while open and returns to the previously focused element.
  // Tab is trapped within the drawer; crossing to the desktop breakpoint
  // closes the drawer and runs this same cleanup.
  const sidebarRef = useRef(null);
  useEffect(() => {
    if (!open || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(max-width: 767px)");
    if (!media.matches) return undefined;
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = [...(sidebarRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [])];
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const onBreakpointChange = (event) => {
      if (!event.matches) onCloseRef.current?.();
    };
    media.addEventListener?.("change", onBreakpointChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      media.removeEventListener?.("change", onBreakpointChange);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus?.();
    };
  }, [open]);

  const handleLogout = () => {
    onClose?.();
    logout();
    navigate("/login", { replace: true });
  };

  const userInitials = initials(user);
  const userName = shortName(user);
  const roleLabel = ROLE_LABELS[role] ?? role;

  const hasRole = (requiredRoles) =>
    requiredRoles.some((requiredRole) => roles.includes(requiredRole) || requiredRole === role);
  const seenDestinations = new Set();
  const visibleSections = navSections
    .filter((section) => !section.roles || hasRole(section.roles))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (seenDestinations.has(item.to) || !hasRole(item.roles)) return false;
        seenDestinations.add(item.to);
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <>
      {/* ── Mobile backdrop ──────────────────────────────────────── */}
      {open && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-20 bg-navy-950/60 md:hidden"
        />
      )}

      {/* ── Sidebar panel ────────────────────────────────────────── */}
      <aside
        ref={sidebarRef}
        id="app-sidebar"
        aria-label="Primary"
        className={[
          "fixed md:sticky top-0 left-0 h-screen flex flex-col z-30 bg-navy-900 text-slate-200 shadow-xl md:shadow-none",
          "transition-all duration-300 ease-in-out",
          // Mobile: slide in/out; Desktop: collapse via width
          open ? "translate-x-0" : "-translate-x-full",
          "md:translate-x-0",
          // Width: collapsed = icon-only on desktop
          collapsed ? "md:w-16" : "md:w-56",
          // Mobile always full width when open
          "w-56",
        ].join(" ")}
      >
        {/* ── Header ───────────────────────────────────────────────── */}
        <div className="flex items-center h-14 shrink-0 px-3 border-b border-white/10">
          {/* School initial badge — always visible */}
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 text-navy-950"
            style={{ background: "linear-gradient(135deg,#c9a84c,#e8cc85)" }}
          >
            M
          </div>

          {/* School name — hidden when collapsed */}
          <div
            className={[
              "ml-2.5 flex-1 min-w-0 transition-all duration-300",
              collapsed ? "md:hidden" : "",
            ].join(" ")}
          >
            <p className="text-xs font-black text-white leading-tight truncate">
              Mukuru Outreach
            </p>
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
              Exam Management
            </p>
          </div>

          {/* Desktop collapse toggle */}
          <button
            onClick={() => onCollapsedChange?.(!collapsed)}
            className={[
              "hidden md:flex items-center justify-center min-h-9 min-w-9 rounded-lg shrink-0 transition-colors text-gold/80 hover:bg-white/10 hover:text-gold",
              collapsed ? "ml-0" : "ml-1",
            ].join(" ")}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          {/* Mobile close button */}
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="md:hidden flex items-center justify-center min-h-9 min-w-9 rounded-lg ml-1 shrink-0 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close sidebar"
          >
            <X size={14} />
          </button>
        </div>

        {/* ── Nav sections ─────────────────────────────────────────── */}
        <nav
          aria-label="Primary"
          className="flex-1 overflow-y-auto overflow-x-hidden py-3 pr-1"
        >
          {visibleSections.map((section) => {
            const visibleItems = section.items;

            return (
              <div key={section.label} className="mb-1">
                {/* Section label — hidden when collapsed */}
                <div
                  className={[
                    "transition-all duration-200 overflow-hidden",
                    collapsed ? "md:h-0 md:opacity-0" : "h-auto opacity-100",
                  ].join(" ")}
                >
                  <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {section.label}
                  </p>
                </div>

                {/* Items */}
                <div className="space-y-0.5 px-2">
                  {visibleItems.map(({ to, label, icon: Icon, showUnreadBadge }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={onClose}
                      className="block"
                    >
                      {({ isActive }) => {
                        const item = (
                          <div
                            className={[
                              "relative flex items-center rounded-xl transition-all duration-150",
                              collapsed
                                ? "md:justify-center md:px-0 md:py-2.5 px-3 py-2"
                                : "px-3 py-2 gap-2.5",
                              isActive
                                ? "bg-navy-800 text-white shadow-[inset_3px_0_0_var(--color-accent)]"
                                : "text-slate-300 hover:bg-white/5 hover:text-white",
                            ].join(" ")}
                          >
                            {/* Icon */}
                            <Icon
                              size={18}
                              aria-hidden="true"
                              className={`shrink-0 ${isActive ? "text-teal-300" : "text-slate-400"}`}
                            />

                            {/* Label — hidden when collapsed on desktop */}
                            <span
                              className={[
                                "text-sm truncate transition-all duration-200",
                                isActive ? "font-semibold text-white" : "font-medium",
                                collapsed ? "md:hidden" : "",
                              ].join(" ")}
                            >
                              {label}
                            </span>

                            {showUnreadBadge && (
                              <UnreadBadge collapsed={collapsed} enabled={!isAdmin} />
                            )}
                          </div>
                        );

                        // Wrap with tooltip only on desktop when collapsed
                        return collapsed ? (
                          <Tooltip label={label}>{item}</Tooltip>
                        ) : (
                          item
                        );
                      }}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* ── User footer ──────────────────────────────────────────── */}
        <div className="shrink-0 p-2 border-t border-white/10">
          {/* Collapsed: just avatar + logout stacked */}
          {/* Expanded: full row */}
          <div
            className={[
              "flex items-center gap-2 rounded-xl px-2 py-2",
              "hover:bg-white/5 transition-colors",
              collapsed ? "md:flex-col md:gap-1.5 md:px-0" : "",
            ].join(" ")}
          >
            {/* Avatar */}
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 bg-navy-800 text-gold border border-gold/30">
              {userInitials}
            </div>

            {/* Name + role — hidden when collapsed */}
            <div
              className={[
                "flex-1 min-w-0 transition-all duration-200",
                collapsed ? "md:hidden" : "",
              ].join(" ")}
            >
              <p className="text-xs font-semibold truncate text-slate-100">
                {userName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {roleLabel}
              </p>
            </div>

            {/* Logout — always visible */}
            {collapsed ? (
              <Tooltip label="Sign out">
                <button
                  onClick={handleLogout}
                  className="flex items-center justify-center min-h-9 min-w-9 rounded-lg hover:bg-red-500/20 transition-colors text-slate-400 hover:text-red-300"
                  aria-label="Sign out"
                >
                  <LogOut size={14} />
                </button>
              </Tooltip>
            ) : (
              <button
                onClick={handleLogout}
                className="flex items-center justify-center min-h-9 min-w-9 rounded-lg hover:bg-red-500/20 transition-colors shrink-0 text-slate-400 hover:text-red-300"
                aria-label="Sign out"
              >
                <LogOut size={14} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
