import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import Navbar from "../src/components/layout/Navbar.jsx";
import AppShell from "../src/components/layout/AppShell.jsx";
import { communicationsApi } from "../src/api";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/api/configuration.api", () => ({
  configurationApi: { read: vi.fn().mockResolvedValue({ revision: "0", sections: {} }) },
}));
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api", () => ({
  communicationsApi: { unreadCount: vi.fn() },
  authApi: { changePassword: vi.fn() },
}));

const adminUser = { id: "admin-1", email: "admin@example.test", display_name: "Ada Admin" };
const teacherUser = { id: "teacher-1", email: "teacher@example.test", display_name: "Tess Teacher" };
const learnerUser = { id: "learner-1", email: "learner@example.test", display_name: "Leo Learner" };
const guardianUser = { id: "guardian-1", email: "guardian@example.test", display_name: "Gia Guardian" };

function renderShell(element, path = "/dashboard") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const renderSidebar = (props = {}, path = "/dashboard") =>
  renderShell(
    <Sidebar open={false} onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} {...props} />,
    path,
  );

let mediaControl;
function installMatchMedia(initialMatches = true) {
  const listeners = new Set();
  const mql = {
    matches: initialMatches,
    media: "(max-width: 767px)",
    onchange: null,
    addEventListener: (type, cb) => { if (type === "change") listeners.add(cb); },
    removeEventListener: (type, cb) => { listeners.delete(cb); },
    addListener: (cb) => listeners.add(cb),
    removeListener: (cb) => listeners.delete(cb),
    dispatchEvent: () => true,
  };
  mediaControl = {
    mql,
    setMatches: (value) => {
      mql.matches = value;
      listeners.forEach((cb) => cb({ matches: value, media: mql.media }));
    },
  };
  window.matchMedia = vi.fn(() => mql);
  return mediaControl;
}

const isInert = (el) => el.hasAttribute("inert") || el.inert === true;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
});

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({ user: learnerUser, role: "learner", roles: ["learner"], logout: vi.fn() });
  communicationsApi.unreadCount.mockResolvedValue({ data: { unread_count: 3 } });
});

afterEach(() => {
  cleanup();
  delete window.matchMedia;
  document.body.style.overflow = "";
});

describe("sidebar role-aware navigation", () => {
  it("shows communications to all roles and notifications only to non-admins, without querying unread for admins", async () => {
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn() });
    renderSidebar();
    expect(await screen.findByRole("link", { name: /communications/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /notifications/i })).toBeNull();
    expect(communicationsApi.unreadCount).not.toHaveBeenCalled();
    cleanup();

    useAuth.mockReturnValue({ user: learnerUser, role: "learner", roles: ["learner"], logout: vi.fn() });
    renderSidebar();
    const link = await screen.findByRole("link", { name: /notifications/i });
    await waitFor(() => expect(link.textContent).toContain("3"));
    expect(communicationsApi.unreadCount).toHaveBeenCalled();
  });

  it("includes the unread count in the Notifications accessible name", async () => {
    renderSidebar();
    const link = await screen.findByRole("link", { name: /notifications \(3 unread\)/i });
    expect(link.textContent).toContain("Notifications");
  });

  it("shows the approved admin hierarchy", async () => {
    useAuth.mockReturnValue({ user: adminUser, role: "SCHOOL_ADMIN", roles: ["SCHOOL_ADMIN"], logout: vi.fn() });
    renderSidebar();
    for (const name of ["Dashboard", "Academic administration", "Teaching & staff", "Examinations", "Assessment management", "Result review", "Attendance", "Communications"]) {
      expect(await screen.findByRole("link", { name: new RegExp(name, "i") }), name).toBeTruthy();
    }
    expect(screen.getByText("School Management")).toBeTruthy();
    expect(screen.getByText("Examinations & Results")).toBeTruthy();
    expect(screen.getByText("Daily Operations")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /my assessments|my results|notifications/i })).toBeNull();
  });

  it("shows the approved teacher hierarchy, including assigned results", async () => {
    useAuth.mockReturnValue({ user: teacherUser, role: "TEACHER", roles: ["TEACHER"], logout: vi.fn() });
    renderSidebar();
    for (const name of ["Dashboard", "My assessments", "Assigned results", "Attendance", "Communications", "Notifications"]) {
      expect(await screen.findByRole("link", { name: new RegExp(name, "i") }), name).toBeTruthy();
    }
    expect(screen.getByText("Teaching & Results")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^examinations$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /academic administration/i })).toBeNull();
  });

  it("shows the learner workspace and omits the redirecting Dashboard duplicate", async () => {
    renderSidebar();
    expect(await screen.findByRole("link", { name: /^my results$/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /attendance/i })).toBeTruthy();
    expect(screen.getByText("My Workspace")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /dashboard/i })).toBeNull();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("shows the guardian family workspace and omits Dashboard", async () => {
    useAuth.mockReturnValue({ user: guardianUser, role: "guardian", roles: ["GUARDIAN"], logout: vi.fn() });
    renderSidebar();
    expect(await screen.findByRole("link", { name: /linked learner results/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /attendance/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /family home/i })).toBeTruthy();
    expect(screen.getByText("Family Workspace")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /dashboard/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^my results$/i })).toBeNull();
  });

  it("preserves access for multi-role accounts as a deduplicated union", async () => {
    useAuth.mockReturnValue({
      user: adminUser,
      role: "TEACHER",
      roles: ["TEACHER", "SCHOOL_ADMIN"],
      logout: vi.fn(),
    });
    renderSidebar();
    expect(await screen.findByRole("link", { name: /examinations/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /communications/i })).toBeTruthy();
    // Attendance exists under both admin and teacher sections; shown once.
    expect(screen.getAllByRole("link", { name: /attendance/i })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: /dashboard/i })).toHaveLength(1);

    cleanup();
    useAuth.mockReturnValue({
      user: teacherUser,
      role: "TEACHER",
      roles: ["TEACHER", "LEARNER"],
      logout: vi.fn(),
    });
    renderSidebar();
    expect(await screen.findByRole("link", { name: /my assessments/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^my results$/i })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /attendance/i })).toHaveLength(1);
  });

  it("marks nested detail routes as current on their parent navigation item", () => {
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn() });
    renderSidebar({}, "/examinations/abc-123");
    expect(screen.getByRole("link", { name: /examinations/i }).getAttribute("aria-current")).toBe("page");
  });
});

describe("mobile drawer", () => {
  beforeEach(() => {
    installMatchMedia(true);
  });

  it("closes on Escape, backdrop click and navigation, with focus moved into the drawer", async () => {
    useAuth.mockReturnValue({ user: teacherUser, role: "teacher", roles: ["teacher"], logout: vi.fn() });
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = renderShell(
      <Sidebar open onClose={onClose} collapsed={false} onCollapsedChange={() => undefined} />,
    );
    const closeButton = screen.getByRole("button", { name: "Close sidebar" });
    expect(document.activeElement).toBe(closeButton);
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();

    const backdrop = container.querySelector('[aria-hidden="true"]');
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("link", { name: /dashboard/i }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("restores body scroll on unmount", () => {
    const { unmount } = renderShell(
      <Sidebar open onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} />,
    );
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes when the viewport crosses to the desktop breakpoint", async () => {
    const onClose = vi.fn();
    renderShell(<Sidebar open onClose={onClose} collapsed={false} onCollapsedChange={() => undefined} />);
    expect(document.body.style.overflow).toBe("hidden");
    mediaControl.setMatches(false);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("makes main inert only while the drawer is open on mobile (AppShell)", async () => {
    const user = userEvent.setup();
    renderShell(
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<button type="button">Content action</button>} />
        </Route>
      </Routes>,
    );

    const main = document.querySelector("main");
    expect(main).toBeTruthy();
    expect(isInert(main)).toBe(false);

    await user.click(screen.getByRole("button", { name: "More" }));
    await waitFor(() => expect(isInert(main)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");

    // Crossing to desktop closes the drawer, removes inert and scroll lock.
    mediaControl.setMatches(false);
    await waitFor(() => expect(isInert(main)).toBe(false));
    await waitFor(() => expect(document.body.style.overflow).toBe(""));
  });

  it("keeps desktop content interactive during sidebar collapse and expansion", async () => {
    installMatchMedia(false);
    renderShell(
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<p>Content</p>} />
        </Route>
      </Routes>,
    );
    expect(screen.queryByRole("navigation", { name: "Quick navigation" })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(localStorage.getItem("school.sidebar.collapsed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(localStorage.getItem("school.sidebar.collapsed")).toBe("false");
    const main = document.querySelector("main");
    await waitFor(() => expect(document.body.style.overflow).toBe(""));
    expect(isInert(main)).toBe(false);
  });
});

describe("navbar account menu", () => {
  it("opens the account menu, closes on Escape restoring focus, and signs out through AuthContext", async () => {
    const user = userEvent.setup();
    const logout = vi.fn();
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout });
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />);

    const trigger = screen.getByRole("button", { name: "User menu" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menuitem", { name: /change password/i })).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("closes the account menu on outside click", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn() });
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />);
    const trigger = screen.getByRole("button", { name: "User menu" });
    await user.click(trigger);
    expect(screen.getByRole("menuitem", { name: /sign out/i })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("false"));
  });

  it("keeps mobile navigation in the bottom bar without a hamburger", async () => {
    installMatchMedia(true);
    renderShell(<AppShell />);
    expect(screen.queryByRole("button", { name: "Open sidebar" })).toBeNull();
    const toggle = screen.getByRole("button", { name: "More" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("app-sidebar");
    const user = userEvent.setup();
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog").id).toBe("app-sidebar");
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(toggle);
  });

  it.each([
    ["/attendance", "Attendance"],
    ["/communications", "Communications"],
    ["/notifications", "Notifications"],
  ])("shows the explicit breadcrumb label for %s", (path, label) => {
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />, path);
    const current = screen.getByText(label, { selector: '[aria-current="page"]' });
    expect(current).toBeTruthy();
  });
});

describe("navbar notification bell", () => {
  it("shows the real unread count to non-admins and links to notifications", async () => {
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />);
    const bell = await screen.findByRole("link", { name: /notifications \(3 unread\)/i });
    expect(bell.getAttribute("href")).toBe("/notifications");
    expect(bell.textContent).toContain("3");
    expect(communicationsApi.unreadCount).toHaveBeenCalled();
  });

  it("shows no count at zero unread", async () => {
    communicationsApi.unreadCount.mockResolvedValue({ data: { unread_count: 0 } });
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />);
    const bell = await screen.findByRole("link", { name: /^notifications$/i });
    expect(bell.textContent).not.toContain("3");
  });

  it("hides the bell for administrators and does not query unread", async () => {
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn() });
    renderShell(<Navbar onMenuClick={() => undefined} sidebarOpen={false} />);
    expect(await screen.findByRole("button", { name: "User menu" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /notifications/i })).toBeNull();
    expect(communicationsApi.unreadCount).not.toHaveBeenCalled();
  });

  it("shares one unread-count query between sidebar badge and navbar bell", async () => {
    renderShell(
      <>
        <Sidebar open={false} onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} />
        <Navbar onMenuClick={() => undefined} sidebarOpen={false} />
      </>,
    );
    const bellAndBadge = await screen.findAllByRole("link", { name: /notifications \(3 unread\)/i });
    expect(bellAndBadge.length).toBeGreaterThanOrEqual(2);
    await waitFor(() => expect(communicationsApi.unreadCount).toHaveBeenCalledTimes(1));
  });
});

describe("school app navigation", () => {
  it.each([
    ["admin", ["/dashboard", "/students", "/finance", "/attendance"]],
    ["teacher", ["/dashboard", "/attendance", "/scheduling", "/assessments"]],
    ["learner", ["/my-results", "/attendance", "/communications"]],
    ["parent", ["/family", "/my-results", "/attendance", "/communications"]],
  ])("uses authorized quick links for %s", async (role, expected) => {
    installMatchMedia(true);
    useAuth.mockReturnValue({ user: {email:"test@example.org"}, role, roles:[role], logout:vi.fn() });
    renderShell(<AppShell />, expected[0]);
    const bar = within(screen.getByRole("navigation", { name: "Quick navigation" }));
    const links = bar.getAllByRole("link");
    expect(links.map(link => link.getAttribute("href"))).toEqual(expected);
    expect(links[0].getAttribute("aria-current")).toBe("page");
    await userEvent.setup().click(links[1]);
    expect(links[1].getAttribute("aria-current")).toBe("page");
  });

  it("finds finance by task and clears the search when reopening More", async () => {
    installMatchMedia(true);
    useAuth.mockReturnValue({ user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn() });
    const user = userEvent.setup();
    renderShell(<AppShell />);
    const more = screen.getByRole("button", { name: "More" });
    await user.click(more);
    const sheet = within(screen.getByRole("dialog"));
    await user.type(sheet.getByRole("searchbox"), "payments");
    expect(sheet.getByRole("link", { name: "Finance" }).getAttribute("href")).toBe("/finance");
    await user.keyboard("{Escape}");
    await user.click(more);
    expect(screen.getByRole("searchbox").value).toBe("");
  });

  it("filters authorized tools and dismisses the sheet after navigation", async () => {
    installMatchMedia(true);
    useAuth.mockReturnValue({ user: teacherUser, role: "teacher", roles: ["teacher", "learner"], logout: vi.fn() });
    const user = userEvent.setup();
    renderShell(<AppShell />);
    await user.click(screen.getByRole("button", {name:"More"}));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getAllByRole("link",{name:"Attendance"})).toHaveLength(1);
    const search = sheet.getByRole("searchbox");
    await user.type(search,"finance");
    expect(sheet.getByText("No matching tools.")).toBeTruthy();
    await user.clear(search);
    await user.type(search,"results");
    await user.click(sheet.getByRole("link",{name:"My results"}));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(isInert(document.querySelector("main"))).toBe(false);
  });
});
