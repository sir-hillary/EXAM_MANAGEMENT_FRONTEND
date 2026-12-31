import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { dailySeries, nairobiDay, shiftDay } from "../src/features/dashboard/analytics";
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
  client.get.mockImplementation((path, options) => {
    if (path in overrides) return overrides[path]();
    if (path === "/attendance/registers") {
      const counts = { SUBMITTED: 9, DRAFT: 4, REOPENED: 1 };
      return Promise.resolve(envelope([], counts[options.params.status]));
    }
    if (path.startsWith("/school/finance/collections?")) {
      const day = new URLSearchParams(path.split("?")[1]).get("to");
      return Promise.resolve({data:{data:{
        totals: {received:"1300",reversed:"1500",net:"-200"},
        daily:[
          {day,received:"1000", reversed:"1500",net:"-500",method:"CASH"},
          {day,received:"300", reversed:"0",net:"300",method:"BANK"},
        ]
      }}});
    }
    if (path === "/school/finance/summary" || path === "/school/finance/summary?term_id=term-1") {
      return Promise.resolve({ data: { data: { by_kind: [{kind:"EXAM", billed:"20000", outstanding:"5000", payments:"10000", discounts:"5000", admission_credit:"0", scholarships:"0", arrears:"0", invoices:2, open_invoices:1}], totals: {
        outstanding: path.includes("?") ? "125050" : "350000",
        billed: "500000", payments: "150000", arrears: "0", invoices: 5, open_invoices: 2,
      } } } });
    }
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
      <Route path="/family" element={<p>Family home destination</p>} />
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
  it("combines collection sources, includes empty dates and refetches by category and period", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminOverview />);
    const selected = await screen.findByRole("button", {name:/received KES 13.00, reversed KES 15.00, net −KES 2.00/});
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    const empty = screen.getAllByRole("button", {name:/received KES 0.00/});
    expect(empty).toHaveLength(6);
    await user.click(empty[0]);
    expect(empty[0].getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", {name:"30 days"}));
    await user.selectOptions(screen.getByLabelText("Collections category"),"EXAM");
    const today=nairobiDay();
    await waitFor(()=>expect(client.get).toHaveBeenCalledWith(
      "/school/finance/collections?from="+shiftDay(today,-29)+"&to="+today+"&kind=EXAM"
    ));
    expect(await screen.findAllByRole("button",{name:/received KES 0.00/})).toHaveLength(29);
  });

  it("separates awards from receipts and handles a missing fee category", async () => {
    const user=userEvent.setup();
    renderWithProviders(<AdminOverview />);
    await screen.findByText("KES 3,500.00");
    await user.click(screen.getByRole("button",{name:"Exam"}));
    expect(screen.getByText("75%")).toBeTruthy();
    expect(screen.getByText("KES 100.00")).toBeTruthy();
    await user.click(screen.getByRole("button",{name:"School"}));
    expect(screen.getByText("No invoices in this selection.")).toBeTruthy();
  });

  it("links school operations and switches the fee summary to the active term", async () => {
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText("KES 3,500.00")).toBeTruthy();
    for (const [name, href] of [["Students & admissions", "/students"], ["Finance", "/finance"], ["Scheduling", "/scheduling"], ["Teaching & staff", "/teaching"]]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
    }
    await screen.findByRole("option", { name: "Current term" });
    await userEvent.setup().selectOptions(screen.getByLabelText("Fee reporting period"), "current");
    expect(await screen.findByText("KES 1,250.50")).toBeTruthy();
  });

  it("keeps the school dashboard usable if fee balances fail", async () => {
    mockAdminApi({ "/school/finance/summary": () => Promise.reject(new Error("Unavailable")) });
    renderWithProviders(<AdminOverview />);
    expect(await screen.findByText(/Fee balances unavailable/)).toBeTruthy();
    expect(await screen.findByRole("link", { name: /learners: 120/i })).toBeTruthy();
  });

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
  it("uses only authorized register totals and applies a single-day filter", async()=>{
    renderWithProviders(<TeacherOverview />);
    await screen.findByText("Registers");
    const input=screen.getByLabelText("Register date");
    fireEvent.change(input,{target:{value:"2025-01-17"}});
    for(const status of ["DRAFT","REOPENED","SUBMITTED"]){
      await waitFor(()=>expect(client.get).toHaveBeenCalledWith("/attendance/registers",{
        params:{status,page:1,limit:1,date_from:"2025-01-17",date_to:"2025-01-17"}
      }));
    }
    expect(await screen.findByText("Submitted")).toBeTruthy();
  });

  it("renders the header, the real assigned-papers count and module shortcuts", async () => {
    renderWithProviders(<TeacherOverview />);

    expect(screen.getByRole("heading", { name: "Teacher workspace" })).toBeTruthy();
    const summary = await screen.findByRole("link", { name: /assigned papers: 14/i });
    expect(summary.getAttribute("href")).toBe("/assessments");
    expect(screen.queryByLabelText("Fee overview")).toBeNull();
    expect(client.get.mock.calls.some(([url])=>url.startsWith("/school/finance"))).toBe(false);
    expect(assessmentsApi.assignedPapers).toHaveBeenCalledWith({ page: 1, limit: 20 });

    for (const [label, href] of [
      ["My students", "/students"],
      ["Scheduling", "/scheduling"],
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
  ])("redirects guardian alias %s to Family home", async (role, roles) => {
    renderDashboard(role, roles);
    expect(await screen.findByText("Family home destination")).toBeTruthy();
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

it("handles Nairobi midnight, year boundaries and exact large totals",()=>{
  expect(nairobiDay(new Date("2026-12-31T21:01:00Z"))).toBe("2027-01-01");
  expect(shiftDay("2027-01-01",-1)).toBe("2026-12-31");
  const rows=dailySeries([{day:"2027-01-01",received:"9007199254740993",reversed:"1",net:"9007199254740992"}],"2026-12-31",2);
  expect(rows[0].received).toBe(0n);
  expect(rows[1].received).toBe(9007199254740993n);
});

it("distinguishes empty collection and register reports from failed requests", async () => {
  const today = nairobiDay();
  const path = "/school/finance/collections?from=" + shiftDay(today, -6) + "&to=" + today;
  mockAdminApi({
    [path]: () => Promise.resolve({ data: { data: {
      totals: { received: "0", reversed: "0", net: "0" }, daily: [],
    } } }),
    "/attendance/registers": () => Promise.resolve(envelope([], 0)),
  });
  renderWithProviders(<AdminOverview />);
  expect(await screen.findByText("No receipts or reversals in this period.")).toBeTruthy();
  expect(await screen.findByText("No registers for this date.")).toBeTruthy();
  cleanup();
  mockAdminApi({
    [path]: () => Promise.reject(new Error("Unavailable")),
    "/attendance/registers": () => Promise.reject(new Error("Unavailable")),
  });
  renderWithProviders(<AdminOverview />);
  expect(await screen.findByText("Retry collections")).toBeTruthy();
  expect(await screen.findByText("Retry attendance")).toBeTruthy();
  expect(await screen.findByText("KES 3,500.00")).toBeTruthy();
});

it("guides administrators without fabricating a year or requesting an undefined term", async () => {
  mockAdminApi({ "/academic/years": () => Promise.resolve(envelope([])) });
  renderWithProviders(<AdminOverview />);
  expect((await screen.findByText("Open academic calendar")).getAttribute("href")).toBe("/academic-admin");
  expect(screen.getByText("Review school settings").getAttribute("href")).toBe("/settings");
  expect(client.get.mock.calls.some(([url]) => url.includes("/terms"))).toBe(false);
});
