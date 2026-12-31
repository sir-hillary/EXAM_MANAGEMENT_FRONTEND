import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AcademicAdmin from "../src/features/academic/AcademicAdmin";
import LearnerDetail from "../src/features/academic/LearnerDetail";
import Sidebar from "../src/components/layout/Sidebar";
import ProtectedRoute from "../src/components/ProtectedRoute";
import Dashboard from "../src/pages/Dashboard.jsx";
import { academicApi, learnerAccountsApi } from "../src/api/academic.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/features/dashboard/AdminOverview.jsx", () => ({ default: () => <p>Canonical administrator overview</p> }));
vi.mock("../src/features/dashboard/TeacherOverview.jsx", () => ({ default: () => <p>Canonical teacher overview</p> }));
vi.mock("../src/api/academic.api.js", () => ({
  academicApi: {
    years: vi.fn(), year: vi.fn(), createYear: vi.fn(), updateYear: vi.fn(), yearAction: vi.fn(),
    terms: vi.fn(), term: vi.fn(), createTerm: vi.fn(), updateTerm: vi.fn(), termAction: vi.fn(),
    divisions: vi.fn(), division: vi.fn(), createDivision: vi.fn(), updateDivision: vi.fn(),
    grades: vi.fn(), grade: vi.fn(), createGrade: vi.fn(), updateGrade: vi.fn(),
    learners: vi.fn(), learner: vi.fn(), createLearner: vi.fn(), updateLearner: vi.fn(),
    placements: vi.fn(), classes: vi.fn(), class: vi.fn(), classLearners: vi.fn(), createClass: vi.fn(), updateClass: vi.fn(), placeLearner: vi.fn(), transitionPlacement: vi.fn(),
    deactivateLearner: vi.fn(),
  },
  learnerAccountsApi: { learner: vi.fn(), action: vi.fn() },
}));

const uuid = "c9d46a09-1624-4ba2-832e-9058181458b3";
const page = (data) => ({ data, meta: { page: 1, limit: 20, total: data.length, total_pages: data.length ? 1 : 0 } });
const year = { id: uuid, code: "2026", name: "School year", starts_on: "2026-01-01", ends_on: "2026-12-31", status: "PLANNED" };
const learner = { id: uuid, admission_number: "A1", first_name: "Ada", last_name: "Test", date_of_birth: null, is_active: true };
const placement = { id: "p1", class_id: uuid, class_name: "Class A", grade_name: "Grade 1", academic_year_code: "2026", starts_on: "2026-01-01", ends_on: null, placement_reason: "Admission" };

function mount(node) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
  return { ...result, queryClient };
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  academicApi.years.mockResolvedValue(page([year]));
  academicApi.year.mockResolvedValue({ data: year });
  academicApi.createYear.mockResolvedValue({ data: year });
  academicApi.updateYear.mockResolvedValue({ data: year });
  academicApi.yearAction.mockResolvedValue({ data: year });
  academicApi.terms.mockResolvedValue(page([]));
  academicApi.createTerm.mockResolvedValue({ data: {} });
  academicApi.divisions.mockResolvedValue(page([{ id: uuid, code: "PRI", name: "Primary", is_active: true }]));
  academicApi.division.mockResolvedValue({ data: { id: uuid, code: "PRI", name: "Primary", is_active: true } });
  academicApi.grades.mockResolvedValue(page([{ id: uuid, code: "G1", name: "Grade 1", display_order: 1, is_active: true }]));
  academicApi.createGrade.mockResolvedValue({ data: {} });
  academicApi.createClass.mockResolvedValue({ data: {} });
  academicApi.learners.mockResolvedValue(page([learner]));
  academicApi.learner.mockResolvedValue({ data: learner });
  academicApi.createLearner.mockResolvedValue({ data: learner });
  academicApi.updateLearner.mockResolvedValue({ data: learner });
  academicApi.placements.mockResolvedValue(page([placement]));
  academicApi.classes.mockResolvedValue(page([{ id: uuid, name: "Class B", grade_code: "G1", academic_year_code: "2026" }]));
  academicApi.placeLearner.mockResolvedValue({ data: placement });
  academicApi.transitionPlacement.mockResolvedValue({ data: placement });
  academicApi.deactivateLearner.mockResolvedValue({ data: { ...learner, is_active: false } });
  learnerAccountsApi.learner.mockResolvedValue({ data: { ...learner, account_id: uuid, account_email: "learner@example.test", account_is_active: true } });
  learnerAccountsApi.action.mockResolvedValue({ data: learner });
});
afterEach(cleanup);

describe("academic administration", () => {
  it("validates and creates a year, refetches the list, and reports errors", async () => {
    const user = userEvent.setup();
    mount(<AcademicAdmin />);
    await screen.findAllByText("School year");
    await user.click(screen.getByRole("button", { name: "Create year" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findAllByRole("alert")).not.toHaveLength(0);
    await user.type(within(dialog).getByLabelText("Code"), "2027");
    await user.type(within(dialog).getByLabelText("Name"), "Next year");
    await user.type(within(dialog).getByLabelText("Start date"), "2027-01-01");
    await user.type(within(dialog).getByLabelText("End date"), "2027-12-31");
    academicApi.createYear.mockRejectedValueOnce({ message: "Duplicate year" });
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Duplicate year")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await screen.findByText("year saved.");
    expect(academicApi.createYear).toHaveBeenLastCalledWith({ code: "2027", name: "Next year", starts_on: "2027-01-01", ends_on: "2027-12-31" });
    expect(academicApi.years.mock.calls.length).toBeGreaterThan(1);
  });

  it("edits a year and confirms lifecycle operations without success on cancellation", async () => {
    const user = userEvent.setup();
    mount(<AcademicAdmin />);
    await user.click((await screen.findAllByRole("button", { name: "View details" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog");
    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Updated year");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await screen.findByText("year saved.");
    expect(academicApi.updateYear).toHaveBeenCalledWith(uuid, expect.objectContaining({ name: "Updated year" }));
    await user.click((await screen.findAllByRole("button", { name: "View details" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Close", exact: true }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(academicApi.yearAction).not.toHaveBeenCalled();
    await user.click((await screen.findAllByRole("button", { name: "View details" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Close", exact: true }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(academicApi.yearAction).toHaveBeenCalledWith(uuid, "close"));
  });

  it("creates and edits learner profiles", async () => {
    const user = userEvent.setup();
    mount(<AcademicAdmin />);
    await user.click(screen.getByRole("button", { name: "Learners", exact: true }));
    await user.click(screen.getByRole("button", { name: "Create learner" }));
    let dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Admission number"), "A1");
    await user.type(within(dialog).getByLabelText("First name"), "Ada");
    await user.type(within(dialog).getByLabelText("Last name"), "Test");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await screen.findByText("learner saved.");
    expect(academicApi.createLearner).toHaveBeenCalledWith({ admission_number: "A1", first_name: "Ada", last_name: "Test", date_of_birth: null });
    await user.click((await screen.findAllByRole("button", { name: "View details" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Edit profile" }));
    dialog = screen.getByRole("dialog");
    await user.clear(within(dialog).getByLabelText("First name"));
    await user.type(within(dialog).getByLabelText("First name"), "Grace");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(academicApi.updateLearner).toHaveBeenCalledWith(uuid, expect.objectContaining({ first_name: "Grace" })));
  });

  it("uses a selected year for term creation", async () => {
    const user = userEvent.setup();
    mount(<AcademicAdmin />);
    await user.click(screen.getByRole("button", { name: "Academic terms" }));
    await screen.findByRole("option", { name: /School year/ });
    await user.selectOptions(screen.getByLabelText("Select academic year"), uuid);
    await waitFor(() => expect(academicApi.terms).toHaveBeenCalledWith(uuid, expect.objectContaining({ page: 1 })));
    await user.click(await screen.findByRole("button", { name: "Create term" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Term number"), "1");
    await user.type(within(dialog).getByLabelText("Name"), "Term 1");
    await user.type(within(dialog).getByLabelText("Start date"), "2026-01-01");
    await user.type(within(dialog).getByLabelText("End date"), "2026-04-01");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(academicApi.createTerm).toHaveBeenCalledWith(uuid, { term_number: 1, name: "Term 1", starts_on: "2026-01-01", ends_on: "2026-04-01" }));
  });

  it("creates grade levels and classes using paginated canonical selectors", async () => {
    const user = userEvent.setup();
    mount(<AcademicAdmin />);
    await user.click(screen.getByRole("button", { name: "Grade levels" }));
    await screen.findByRole("option", { name: /Primary/ });
    await user.selectOptions(screen.getByLabelText("Select division"), uuid);
    await user.click(await screen.findByRole("button", { name: "Create grade level" }));
    let dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Code"), "g2");
    await user.type(within(dialog).getByLabelText("Name"), "Grade 2");
    await user.type(within(dialog).getByLabelText("Display order"), "2");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(academicApi.createGrade).toHaveBeenCalledWith(uuid, { code: "G2", name: "Grade 2", display_order: 2 }));
    await user.click(screen.getByRole("button", { name: "Classes", exact: true }));
    await user.click(screen.getByRole("button", { name: "Create class" }));
    dialog = screen.getByRole("dialog");
    await within(dialog).findByRole("option", { name: /School year/ });
    await user.selectOptions(within(dialog).getByLabelText("Select academic year"), uuid);
    await within(dialog).findByRole("option", { name: /Primary/ });
    await user.selectOptions(within(dialog).getByLabelText("Select division"), uuid);
    await within(dialog).findByRole("option", { name: /Grade 1/ });
    await user.selectOptions(within(dialog).getByLabelText("Select grade level"), uuid);
    await user.type(within(dialog).getByLabelText("Name"), "A");
    await user.type(within(dialog).getByLabelText("Capacity (optional)"), "40");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(academicApi.createClass).toHaveBeenCalledWith({ academic_year_id: uuid, grade_level_id: uuid, name: "A", capacity: 40 }));
  });

  it("does not offer closed-year edits", async () => {
    const user = userEvent.setup();
    academicApi.year.mockResolvedValue({ data: { ...year, status: "CLOSED" } });
    mount(<AcademicAdmin />);
    await user.click((await screen.findAllByRole("button", { name: "View details" }))[0]);
    await screen.findByText("Closed records and terms in closed years cannot be edited; closed records cannot be reopened.");
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Activate" })).toBeNull();
  });
});

describe("learner placement", () => {
  it.each(["TRANSFER", "PROMOTION", "REPETITION", "COMPLETION", "LEFT_SCHOOL"])("confirms %s and refreshes current placement and history", async (operation) => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    academicApi.transitionPlacement.mockImplementation(async () => {
      academicApi.placements.mockResolvedValue(page([{ ...placement, class_name: "Updated class" }]));
      return { data: placement };
    });
    mount(<LearnerDetail id={uuid} onClose={() => {}} onEdit={() => {}} onSaved={onSaved} />);
    await screen.findByText(/Class A · Grade 1/);
    await user.click(screen.getByRole("button", { name: operation.replaceAll("_", " ").toLowerCase() }));
    if (["TRANSFER", "PROMOTION", "REPETITION"].includes(operation)) {
      await screen.findByRole("option", { name: /Class B/ });
      await user.selectOptions(screen.getByLabelText("Select destination class"), uuid);
    }
    await user.type(screen.getByLabelText("Effective date"), "2026-06-01");
    await user.type(screen.getByLabelText("Reason"), "Documented reason");
    await user.click(screen.getByRole("button", { name: "Review change" }));
    expect(academicApi.transitionPlacement).not.toHaveBeenCalled();
    if (["TRANSFER", "PROMOTION", "REPETITION"].includes(operation)) {
      expect(screen.getByText(/Class B · G1 · 2026/)).toBeTruthy();
    }
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(academicApi.transitionPlacement).toHaveBeenCalledWith(uuid, {
      operation, effective_on: "2026-06-01", reason: "Documented reason",
      ...(["TRANSFER", "PROMOTION", "REPETITION"].includes(operation) ? { destination_class_id: uuid } : {}),
    });
    expect(academicApi.placements.mock.calls.length).toBeGreaterThanOrEqual(4);
    await screen.findByText(/Updated class · Grade 1/);
  });

  it("creates initial placement and handles a failed account action without success", async () => {
    academicApi.placements.mockResolvedValue(page([]));
    learnerAccountsApi.action.mockRejectedValue({ message: "Account action rejected" });
    const user = userEvent.setup();
    const onSaved = vi.fn();
    mount(<LearnerDetail id={uuid} onClose={() => {}} onEdit={() => {}} onSaved={onSaved} />);
    await user.click(await screen.findByRole("button", { name: "Initial placement" }));
    await screen.findByRole("option", { name: /Class B/ });
    await user.selectOptions(screen.getByLabelText("Select destination class"), uuid);
    await user.type(screen.getByLabelText("Start date"), "2026-01-01");
    await user.type(screen.getByLabelText("Reason"), "Admission");
    await user.click(screen.getByRole("button", { name: "Review change" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(academicApi.placeLearner).toHaveBeenCalledWith(uuid, { class_id: uuid, starts_on: "2026-01-01", reason: "Admission" }));
    await screen.findByRole("button", { name: "Deactivate login" });
    onSaved.mockClear();
    await user.click(screen.getByRole("button", { name: "Deactivate login" }));
    await user.type(screen.getByLabelText("Reason"), "Audit");
    await user.click(screen.getByRole("button", { name: "Review change" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Account action rejected")).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("confirms login account activation and profile deactivation separately", async () => {
    academicApi.placements.mockResolvedValue(page([]));
    learnerAccountsApi.learner.mockResolvedValue({ data: { ...learner, account_id: uuid, account_email: "learner@example.test", account_is_active: false } });
    const user = userEvent.setup();
    mount(<LearnerDetail id={uuid} onClose={() => {}} onEdit={() => {}} onSaved={() => {}} />);
    await user.click(await screen.findByRole("button", { name: "Activate login" }));
    await user.type(screen.getByLabelText("Reason"), "Restore access");
    await user.click(screen.getByRole("button", { name: "Review change" }));
    expect(learnerAccountsApi.action).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(learnerAccountsApi.action).toHaveBeenCalledWith(uuid, "activate", "Restore access"));
    await user.click(await screen.findByRole("button", { name: "Deactivate profile" }));
    expect(academicApi.deactivateLearner).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(academicApi.deactivateLearner).toHaveBeenCalledWith(uuid));
  });
});

it("restricts the academic navigation and route to administrator roles", () => {
  useAuth.mockReturnValue({ role: "teacher", isAuthenticated: true, isLoading: false, user: {}, logout: vi.fn() });
  const { unmount } = render(<MemoryRouter initialEntries={["/academic-admin"]}>
    <Sidebar /><Routes><Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN"]} />}><Route path="/academic-admin" element={<p>Protected academic screen</p>} /><Route path="/teaching" element={<p>Protected teaching screen</p>} /></Route><Route path="/unauthorized" element={<p>Access denied</p>} /></Routes>
  </MemoryRouter>);
  expect(screen.queryByRole("link", { name: "Academic administration" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Teaching & staff" })).toBeNull();
  expect(screen.getByText("Access denied")).toBeTruthy();
  unmount();
  useAuth.mockReturnValue({ role: "SCHOOL_ADMIN", isAuthenticated: true, isLoading: false, user: {}, logout: vi.fn() });
  render(<MemoryRouter initialEntries={["/academic-admin"]}>
    <Sidebar /><Routes><Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN"]} />}><Route path="/academic-admin" element={<p>Protected academic screen</p>} /><Route path="/teaching" element={<p>Protected teaching screen</p>} /></Route></Routes>
  </MemoryRouter>);
  expect(screen.getByRole("link", { name: "Academic administration" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Teaching & staff" })).toBeTruthy();
  expect(screen.getByText("Protected academic screen")).toBeTruthy();
  cleanup();
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher", "admin"], isAuthenticated: true, isLoading: false, user: {}, logout: vi.fn() });
  render(<MemoryRouter initialEntries={["/teaching"]}>
    <Sidebar /><Routes><Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN"]} />}><Route path="/teaching" element={<p>Protected teaching screen</p>} /></Route></Routes>
  </MemoryRouter>);
  expect(screen.getByRole("link", { name: "Teaching & staff" })).toBeTruthy();
  expect(screen.getByText("Protected teaching screen")).toBeTruthy();
});

it("uses canonical dashboards for all assigned roles and does not render legacy teacher dashboards", () => {
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher", "admin"], isAuthenticated: true, isLoading: false, user: {}, logout: vi.fn() });
  const { unmount } = render(<MemoryRouter initialEntries={["/dashboard"]}>
    <Routes><Route path="/dashboard" element={<Dashboard />} /></Routes>
  </MemoryRouter>);
  expect(screen.getByText("Canonical administrator overview")).toBeTruthy();
  unmount();
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"], isAuthenticated: true, isLoading: false, user: {}, logout: vi.fn() });
  render(<MemoryRouter initialEntries={["/dashboard"]}>
    <Routes><Route path="/dashboard" element={<Dashboard />} /></Routes>
  </MemoryRouter>);
  expect(screen.getByText("Canonical teacher overview")).toBeTruthy();
  expect(screen.queryByText(/teacher workspace is not available/i)).toBeNull();
});

it("shows available places only for classes with a known capacity and supports clearing search", async () => {
  const user = userEvent.setup();
  academicApi.classes.mockResolvedValue(page([
    { id: "a", name: "Grade 3", is_active: true, active_learner_count: 21, capacity: 30 },
    { id: "b", name: "Grade 4", is_active: true, active_learner_count: 18, capacity: null },
  ]));
  mount(<AcademicAdmin />);
  await user.click(screen.getByRole("button", { name: "Classes" }));
  await screen.findByText("9 places left");
  expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  await user.type(screen.getByLabelText("Search classes"), "3");
  await user.click(await screen.findByRole("button", { name: "Reset filters" }));
  expect(screen.getByLabelText("Search classes").value).toBe("");
  await waitFor(() => expect(academicApi.classes).toHaveBeenLastCalledWith(expect.objectContaining({search:"",page:1})));
});

it("opens grade management with the requested division selected", async () => {
  academicApi.divisions.mockResolvedValue(page([]));
  mount(<AcademicAdmin section="grades" division={uuid} />);
  await screen.findByText("Grade 1");
  expect(screen.getByLabelText("Select division").value).toBe(uuid);
  await screen.findByRole("option", { name: "Primary · PRI" });
  expect(academicApi.grades).toHaveBeenCalledWith(uuid, expect.any(Object));
});
