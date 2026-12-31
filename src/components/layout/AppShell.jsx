import { Suspense, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import MobileNavigation from "./MobileNavigation";

const mobileQuery = "(width < 48rem)";
const displayKey = "school.display";
const preference = "school.sidebar.collapsed";

function AppShell() {
  const { key, pathname } = useLocation();
  const [menuKey, setMenuKey] = useState(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(preference) === "true";
    } catch {
      return false;
    }
  });
  const [mobile, setMobile] = useState(() => window.matchMedia?.(mobileQuery).matches ?? false);
  const [preferences, setPreferences] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(displayKey));
      return saved && typeof saved === "object" ? saved : {};
    } catch {
      return {};
    }
  });
  const [storageError, setStorageError] = useState(false);
  function changePreference(name, value) {
    const next = { ...preferences, [name]: value };
    setPreferences(next);
    try {
      localStorage.setItem(displayKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("school-large", !!preferences.large);
    root.classList.toggle("school-still", !!preferences.motion);
    root.classList.toggle("school-contrast", !!preferences.contrast);
    return () => root.classList.remove("school-large", "school-still", "school-contrast");
  }, [preferences]);
  const trigger = useRef(null);
  const main = useRef(null);
  const open = mobile && menuKey === key;

  useEffect(() => {
    const media = window.matchMedia?.(mobileQuery);
    function resize(event) {
      setMobile(event.matches);
      setMenuKey(null);
    }
    media?.addEventListener?.("change", resize);
    return () => media?.removeEventListener?.("change", resize);
  }, []);

  useEffect(() => {
    main.current.scrollTop = 0;
    main.current.scrollLeft = 0;
  }, [pathname]);

  function toggleCollapse(value) {
    setCollapsed(value);
    try {
      localStorage.setItem(preference, String(value));
    } catch {
      /* Keep the preference in memory when storage is blocked. */
    }
  }

  return (
    <div className="school-shell flex h-screen h-dvh overflow-hidden bg-slate-50">
      <Sidebar
        key={mobile ? (open ? "sheet" : "closed") : "desktop"}
        mobile={mobile}
        open={open}
        onClose={() => setMenuKey(null)}
        returnFocus={trigger}
        collapsed={!mobile && collapsed}
        onCollapsedChange={toggleCollapse}
      />
      <div inert={open || undefined} className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar />
        <main
          ref={main}
          inert={open || undefined}
          className="min-h-0 flex-1 overflow-auto overscroll-contain p-3 sm:p-5 lg:p-6"
        >
          <Suspense fallback={<p role="status">Loading workspace…</p>}>
            <Outlet context={{ preferences, changePreference, storageError }} />
          </Suspense>
        </main>
        {mobile && <MobileNavigation triggerRef={trigger} open={open} onOpen={() => setMenuKey(key)} />}
      </div>
    </div>
  );
}
export default AppShell;
