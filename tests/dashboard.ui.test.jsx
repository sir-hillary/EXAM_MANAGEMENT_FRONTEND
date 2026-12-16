import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminOverview from "../src/features/dashboard/AdminOverview.jsx";
import TeacherOverview from "../src/features/dashboard/TeacherOverview.jsx";
import Dashboard from "../src/pages/Dashboard.jsx";
import client from "../src/api/client.js";
import { assessmentsApi } from "../src/api/assessments.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client.js", () => ({ default: { get: vi.fn() } }));
vi.mock("../src/api/assessments.api.js", () => ({ assessmentsApi: { assignedPapers: vi.fn() } }));

const envelope = (data, total = data.length) => ({
  data: { data, meta: { page: 1, limit: 5, total, total_pages: 1 } },
});

function mockAdminApi(overrides = {}) {
  client.get.mockImplementation((path) => {
    if (path in overrides) return overrides[path]();
    switch (path) {
      case "/academic/learners": return Promise.resolve(envelope([], 120));
      case "/teaching/teachers": return Promise.resolve(envelope([], 45));
      case "/academic/classes": return Promise.resolve(envelope([], 12));
      case "/teaching/subjects": return Promise.resolve(envelope([], 9));
      case "/examinations": return Promise.resolve(envelope([
        { id: "exam-1", title: "Midterm examinations", status: "ACTIVE" },
        { id: "exam-2", title: "End-of-term examinations", status: "DRAFT" },
      ], 7));
      case "/academic/years": return Promise.resolve(envelope([{ id: "year-1", name: "2026" }], 1));
      default:
        if (path.startsWith("/academic/years/year-1/terms")) {
          return Promise.resolve(envelope([{ id: "term-1", name: "Term 2" }], 1));
        }
        return Promise.reject(new Error(`Unexpected path ${path}`));
    }
  });
}

function renderWithProviders(element, path = "/dashboard") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const renderDashboard = (role, roles) => {
  useAuth.mockReturnValue({ role, roles, user: { email: "user@example.test" }, logout: vi.fn() });
  return renderWithProviders(
    <Routes>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/my-results" element={<p>Learner results destination</p>} />
      <Route path="/unauthorized" element={<p>Unauthorized destination</p>} />
    </Routes>,
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  mockAdminApi();
  // The wrapper returns the unwrapped envelope ({ data, meta }).
  assessmentsApi.assignedPapers.mockResolvedValue({
    data: [{ id: "paper-1" }],
    meta: { page: 1, limit: 20, total: 14, total_pages: 1 },
  });
  useAuth.mockReturnValue({
    user: { email: "admin@example.test" }, role: "admin", roles: ["admin"], logout: vi.fn(),
  });
});

afterEach(() => cleanup());

describe("AdminOverview", () => {
  it("renders the four real totals, calendar context, examination links and shortcuts", async () => {
    renderWithProviders(<AdminOverview />);

    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(await screen.findByText("2026")).toBeTruthy();
    expect(await screen.findByText(/Term 2/)).toBeTruthy();

    const expected = [
      [/learners: 120/i, "/academic-admin"],
      [/teachers: 45/i, "/teaching"],
      [/classes: 12/i, "/academic-admin"],
      [/subjects: 9/i, "/teaching"],
    ];
    for (const [name, href] of expected) {
      const link = await screen.findByRole("link", { name });
      expect(link.getAttribute("href")).toBe(href);
    }

    const examLink = await screen.findByRole("link", { name: /midterm examinations/i });
    expect(examLink.getAttribute("href")).toBe("/examinations/exam-1");
    expect(screen.getByRole("link", { name: /end-of-term examinations/i }).getAttribute("href"))
      .toBe("/examinations/exam-2");
    expect(screen.getByText("ACTIVE")).toBeTruthy();
    expect(screen.getByText("DRAFT")).toBeTruthy();
    expect(screen.getByText(/7 examinations in total/i)).toBeTruthy();

    for (const [label, href] of [
      ["Result review", "/result-review"],
      ["Assessment management", "/assessment-management"],
      ["Attendance", "/attendance"],
      ["Communications", "/communications"],
    ]) {
      expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(href);
    }
  });

  it("keeps request parameters and query isolation: one failed metric shows retry without collapsing the page", async () => {
    mockAdminApi({ "/teaching/teachers": () => Promise.reject(new Error("Teachers unavailable")) });
    const user = userEvent.setup();
    renderWithProviders(<AdminOverview />);

    expect(await screen.findByRole("link", { name: /learners: 120/i })).toBeTruthy();
    expect(await screen.findByText("Teachers unavailable")).toBeTruthy();

    mockAdminApi();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: /teachers: 45/i })).toBeTruthy();
  });

  it("renders a loading state before counts resolve", async () => {
    mockAdminApi({
      "/academic/learners": () => new Promise(() => {}),
      "/teaching/teachers": () => new Promise(() => {}),
      "/academic/classes": () => new Promise(() => {}),
      "/teaching/subjects": () => new Promise(() => {}),
      "/examinations": () => new Promise(() => {}),
      "/academic/years": () => new Promise(() => {}),
    });
    renderWithProviders(<AdminOverview />);
    expect(screen.getByRole("status", { name: /loading learners/i })).toBeTruthy();
    expect(screen.getByRole("status", { name: /loading examinations/i })).toBeTruthy();
  });

  it("does not crash when response metadata is missing", async () => {
    mockAdminApi({ "/academic/learners": () => Promise.resolve({ data: { data: [] } }) });
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText("Not available")).toBeTruthy();
    expect(await screen.findByRole("link", { name: /teachers: 45/i })).toBeTruthy();
  });

  it("shows the shared empty state when there are no examinations", async () => {
    mockAdminApi({ "/examinations": () => Promise.resolve(envelope([], 0)) });
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText("No examinations found")).toBeTruthy();
  });

  it("shows a retryable error state for recent examinations", async () => {
    mockAdminApi({ "/examinations": () => Promise.reject(new Error("Examinations unavailable")) });
    const user = userEvent.setup();
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText("Examinations unavailable")).toBeTruthy();

    mockAdminApi();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: /midterm examinations/i })).toBeTruthy();
  });
});

describe("TeacherOverview", () => {
  it("renders the header, the real assigned-papers count and module shortcuts", async () => {
    renderWithProviders(<TeacherOverview />);

    expect(screen.getByRole("heading", { name: "Teacher workspace" })).toBeTruthy();
    const summary = await screen.findByRole("link", { name: /assigned papers: 14/i });
    expect(summary.getAttribute("href")).toBe("/assessments");
    expect(assessmentsApi.assignedPapers).toHaveBeenCalledWith({ page: 1, limit: 20 });

    for (const [label, href] of [
      ["My assessments", "/assessments"],
      ["Assigned results", "/result-review"],
      ["Attendance", "/attendance"],
      ["Communications", "/communications"],
    ]) {
      expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(href);
    }
  });

  it("shows a retryable error state and recovers on retry", async () => {
    assessmentsApi.assignedPapers.mockRejectedValueOnce(new Error("Papers unavailable"));
    const user = userEvent.setup();
    renderWithProviders(<TeacherOverview />);

    expect(await screen.findByText("Papers unavailable")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: /assigned papers: 14/i })).toBeTruthy();
  });

  it("handles missing metadata without crashing", async () => {
    assessmentsApi.assignedPapers.mockResolvedValue({ data: [] });
    renderWithProviders(<TeacherOverview />);
    expect(await screen.findByText("Not available")).toBeTruthy();
  });

  it("shows a loading state", () => {
    assessmentsApi.assignedPapers.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<TeacherOverview />);
    expect(screen.getByRole("status", { name: /loading assigned papers/i })).toBeTruthy();
  });
});

describe("Dashboard role routing", () => {
  it("renders AdminOverview for administrators, including admin+teacher precedence", async () => {
    renderDashboard("admin", ["admin"]);
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    cleanup();

    renderDashboard("teacher", ["teacher", "SCHOOL_ADMIN"]);
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
  });

  it("renders TeacherOverview for teachers", async () => {
    renderDashboard("TEACHER", ["TEACHER"]);
    expect(await screen.findByRole("heading", { name: "Teacher workspace" })).toBeTruthy();
  });

  it("redirects learners to My Results", async () => {
    renderDashboard("learner", ["learner"]);
    expect(await screen.findByText("Learner results destination")).toBeTruthy();
  });

  it.each([
    ["parent", ["parent"]],
    ["PARENT", ["PARENT"]],
    ["guardian", ["guardian"]],
    ["GUARDIAN", ["GUARDIAN"]],
    ["PARENT/GUARDIAN", ["PARENT/GUARDIAN"]],
    ["PARENT_GUARDIAN", ["PARENT_GUARDIAN"]],
  ])("redirects guardian alias %s to My Results", async (role, roles) => {
    renderDashboard(role, roles);
    expect(await screen.findByText("Learner results destination")).toBeTruthy();
  });

  it("redirects unsupported roles to unauthorized", async () => {
    renderDashboard("auditor", ["auditor"]);
    expect(await screen.findByText("Unauthorized destination")).toBeTruthy();
  });

  it("falls back to the primary role when roles[] is empty", async () => {
    renderDashboard("teacher", []);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Teacher workspace" })).toBeTruthy());
  });
});
