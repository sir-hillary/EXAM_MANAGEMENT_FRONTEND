import { useSchoolBrand } from "../../schoolConfig";
import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { X, LogOut, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { navigationFor } from "./navigation";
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

// Role display labels
const ROLE_LABELS = {
  admin: "Administrator",
  staff: "Staff",
  SCHOOL_ADMIN: "Administrator",
  teacher: "Teacher",
  TEACHER: "Teacher",
  learner: "Learner",
  LEARNER: "Learner",
  parent: "Parent/guardian",
  PARENT: "Parent/guardian",
  guardian: "Parent/guardian",
  GUARDIAN: "Parent/guardian",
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
const Sidebar = ({ open, onClose, collapsed, onCollapsedChange, mobile = false, returnFocus }) => {
  const {name:schoolName,logo} = useSchoolBrand();
  const { access, role, roles = [], user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = roles.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value)) || role === "admin" || role === "SCHOOL_ADMIN";

  const [filter, setFilter] = useState("");
  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Mobile sheet: Escape closes, body scroll locks, focus moves to the
  // close button while open and returns to the previously focused element.
  // Tab is trapped within the drawer; crossing to the desktop breakpoint
  // closes the drawer and runs this same cleanup.
  const sidebarRef = useRef(null);
  useEffect(() => {
    if (!open || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(width < 48rem)");
    if (!media.matches) return undefined;
    const previouslyFocused = returnFocus?.current ?? document.activeElement;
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
  }, [open, returnFocus]);

  const handleLogout = async () => {
    onClose?.();
    await logout();
    navigate("/login", { replace: true });
  };

  const userInitials = initials(user);
  const userName = shortName(user);
  const roleLabel = ROLE_LABELS[role] ?? role;

  const search = collapsed && !mobile ? "" : filter.trim().toLowerCase();
  const visibleSections = navigationFor(role, roles, access)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        [group.label, item.label, item.to.slice(1), item.keywords].join(" ").toLowerCase().includes(search),
      ),
    }))
    .filter((group) => group.items.length);

  if (mobile && !open) return null;

  return (
    <>
      {/* ── Mobile backdrop ──────────────────────────────────────── */}
      {open && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-[60] bg-navy-950/60 backdrop-blur-sm md:hidden"
        />
      )}

      {/* ── Sidebar panel ────────────────────────────────────────── */}
      <aside
        ref={sidebarRef}
        id="app-sidebar"
        aria-label={mobile ? "All school tools" : "Primary"}
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile || undefined}
        className={mobile
          ? "mobile-sheet fixed inset-x-0 bottom-0 z-[61] flex max-h-[90dvh] flex-col rounded-t-3xl bg-navy-900 text-white shadow-2xl"
          : "hidden md:flex h-full shrink-0 flex-col bg-navy-900 text-slate-200 motion-safe:transition-[width] " +
            (collapsed ? "w-20" : "w-60 xl:w-64")}
      >
        {mobile && <div aria-hidden="true" className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-white/30" />}
        {/* ── Header ───────────────────────────────────────────────── */}
        <div className="flex items-center h-16 shrink-0 px-3 border-b border-white/10">
          {/* School initial badge */}
          <div
            className={(collapsed ? "md:hidden " : "") + "w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 text-navy-950"}
            style={{ background: "var(--color-gold)" }}
          >
            {logo ? <img src={logo} className="size-8 rounded-lg bg-white object-contain" alt="" /> : schoolName.charAt(0).toUpperCase()}
          </div>

          {/* School name — hidden when collapsed */}
          <div
            className={[
              "ml-2.5 flex-1 min-w-0 transition-all duration-300",
              collapsed ? "md:hidden" : "",
            ].join(" ")}
          >
            <p title={schoolName} className="line-clamp-2 wrap-anywhere text-xs font-bold text-white leading-tight">
              {schoolName}
            </p>
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
              School portal
            </p>
          </div>

          {!mobile && (
            <button
              onClick={() => { setFilter(""); onCollapsedChange?.(!collapsed); }}
              className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
            >
              {collapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
            </button>
          )}
          {/* Mobile close button */}
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="md:hidden flex items-center justify-center min-h-11 min-w-11 rounded-lg ml-1 shrink-0 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {!collapsed && (
          <label className="mx-3 mt-3 flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-slate-300 focus-within:ring-2 focus-within:ring-teal-300">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Find a school tool" placeholder="Find a tool"
              value={filter} onChange={(event) => setFilter(event.target.value)}
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-slate-400 md:text-sm" />
          </label>
        )}
        {!visibleSections.length && <p role="status" className="p-4 text-sm">No matching tools.</p>}
        {/* ── Nav sections ─────────────────────────────────────────── */}
        <nav
          aria-label="Primary"
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-3"
        >
          {visibleSections.map((section) => {
            const visibleItems = section.items;

            return (
              <div key={section.label} className="mb-3">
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
                <div className="grid grid-cols-2 gap-2 px-3 md:grid-cols-1 md:gap-1">
                  {visibleItems.map(({ to, label, icon: Icon, showUnreadBadge }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => { setFilter(""); onClose?.(); }}
                      aria-label={collapsed ? label : undefined}
                      title={collapsed ? label : undefined}
                      className="block min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-teal-300"
                    >
                      {({ isActive }) => {
                        const item = (
                          <div
                            className={[
                              "relative flex h-full min-h-12 items-center rounded-xl transition-colors md:min-h-11",
                              collapsed
                                ? "justify-center px-0 py-2.5"
                                : "px-3 py-2 gap-2.5",
                              isActive
                                ? "bg-teal-400/15 text-white shadow-[inset_3px_0_0_#5eead4]"
                                : "bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white md:bg-transparent",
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
                                "text-sm break-words min-w-0 transition-colors",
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
                  className="flex items-center justify-center min-h-11 min-w-11 rounded-lg hover:bg-red-500/20 transition-colors text-slate-400 hover:text-red-300"
                  aria-label="Sign out"
                >
                  <LogOut size={14} />
                </button>
              </Tooltip>
            ) : (
              <button
                onClick={handleLogout}
                className="flex items-center justify-center min-h-11 min-w-11 rounded-lg hover:bg-red-500/20 transition-colors shrink-0 text-slate-400 hover:text-red-300"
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
