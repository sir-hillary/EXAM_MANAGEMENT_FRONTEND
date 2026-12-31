import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ResultReview from "../src/features/results/ResultReview.jsx";
import LearnerResults from "../src/features/results/LearnerResults.jsx";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import { examinationsApi } from "../src/api/examinations.api.js";
import { examinationResultsApi } from "../src/api/examinationResults.api.js";
import { learnerPortalApi } from "../src/api/learnerPortal.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/examinations.api.js", () => ({
  examinationsApi: {
    list: vi.fn(), classes: vi.fn(), subjects: vi.fn(), rosters: vi.fn(),
  },
}));
vi.mock("../src/api/examinationResults.api.js", () => ({
  examinationResultsApi: {
    readiness: vi.fn(), subjectResults: vi.fn(), overallResults: vi.fn(),
    calculateSubjects: vi.fn(), calculateOverall: vi.fn(), calculateOverallLearner: vi.fn(), calculateSubject: vi.fn(),
    transition: vi.fn(), history: vi.fn(),
  },
}));
vi.mock("../src/api/learnerPortal.api.js", () => ({
  learnerPortalApi: {
    me: vi.fn(), guardianMe: vi.fn(), guardianLearners: vi.fn(), published: vi.fn(),
  },
}));

const examinationId = "11111111-1111-4111-8111-111111111111";
const classId = "22222222-2222-4222-8222-222222222222";
const subjectId = "33333333-3333-4333-8333-333333333333";
const resultId = "44444444-4444-4444-8444-444444444444";
const learnerId = "55555555-5555-4555-8555-555555555555";
const page = (data, total = data.length) => ({
  data,
  meta: { page: 1, limit: 20, total, total_pages: Math.ceil(total / 20) },
});
const result = (changes = {}) => ({
  result_record_id: resultId,
  learner_id: learnerId,
  lifecycle_status: "DRAFT",
  calculation_status: "COMPLETE",
  stale: false,
  earned_marks: "75",
  maximum_marks: "100",
  percentage: "75.00",
  version_number: 1,
  calculated_at: "2026-10-10T09:00:00Z",
  blockers: [],
  ...changes,
});
const source = {
  examination_subject_id: subjectId,
  paper_id: "66666666-6666-4666-8666-666666666666",
  assessment_id: "77777777-7777-4777-8777-777777777777",
  assessment_version: 2,
  assessment_outcome: "ASSESSED",
  marks_obtained: "75",
  configured_maximum_marks: "100",
  assessment_submission_status: "SUBMITTED",
  paper_submission_status: "SUBMITTED",
};

function renderReview(path = "/result-review") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/result-review" element={<ResultReview />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

function renderPortal() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter><LearnerResults /></MemoryRouter>
    </QueryClientProvider>,
  );
}

async function selectAdminScope(user) {
  await screen.findByRole("option", { name: "Mid-year examination" });
  await user.selectOptions(screen.getByLabelText("Examination"), examinationId);
  await user.selectOptions(await screen.findByLabelText("Class"), classId);
  await user.selectOptions(await screen.findByLabelText("Subject"), subjectId);
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  useAuth.mockReturnValue({ role: "admin", roles: ["admin"] });
  examinationsApi.list.mockResolvedValue(page([{ id: examinationId, title: "Mid-year examination" }]));
  examinationsApi.classes.mockResolvedValue(page([{ class_id: classId, class_name: "Grade 5 A" }]));
  examinationsApi.subjects.mockResolvedValue(page([{
    id: subjectId, subject_code: "MATH", subject_name: "Mathematics",
  }]));
  examinationsApi.rosters.mockResolvedValue(page([{
    learner_id: learnerId, admission_number: "A-001", first_name: "Ada", last_name: "Lovelace",
  }]));
  examinationResultsApi.readiness.mockResolvedValue({ data: [{
    learner_id: learnerId, examination_subject_id: subjectId,
    calculation_status: "COMPLETE", blockers: [], sources: [source], result: null,
  }] });
  examinationResultsApi.subjectResults.mockResolvedValue(page([result()]));
  examinationResultsApi.overallResults.mockResolvedValue(page([result()]));
  examinationResultsApi.calculateSubjects.mockResolvedValue({ data: [result()] });
  examinationResultsApi.calculateOverall.mockResolvedValue({ data: [result()] });
  examinationResultsApi.calculateOverallLearner.mockResolvedValue({ data: [result()] });
  examinationResultsApi.calculateSubject.mockResolvedValue({ data: [result()] });
  examinationResultsApi.transition.mockResolvedValue({ data: { action: "PUBLISHED" } });
  examinationResultsApi.history.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, total_pages: 0 } });
  learnerPortalApi.me.mockResolvedValue({ data: {
    id: learnerId, first_name: "Ada", last_name: "Lovelace", admission_number: "A-001",
  } });
  learnerPortalApi.guardianMe.mockResolvedValue({ data: {
    id: "guardian-id", first_name: "Grace", last_name: "Hopper",
  } });
  learnerPortalApi.guardianLearners.mockResolvedValue(page([]));
  learnerPortalApi.published.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, total_pages: 0 } });
});
afterEach(cleanup);

describe("administrator result workflow", () => {
  it("shows backend readiness, paper submission state, and learner identity without calculating in the UI", async () => {
    const user = userEvent.setup();
    renderReview();
    await selectAdminScope(user);
    expect(examinationsApi.list).toHaveBeenCalledWith({workflow: "CLASS", page: 1, limit: 20});

    expect((await screen.findAllByText(/Ada Lovelace · A-001/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Inputs complete · not calculated/)).toBeTruthy();
    await user.click(screen.getByText("Paper inputs returned by backend (1)"));
    expect(await screen.findByText(/ASSESSED/)).toBeTruthy();
    expect(screen.getAllByText("SUBMITTED").length).toBeGreaterThan(0);
    expect(examinationResultsApi.readiness).toHaveBeenCalledWith(examinationId, classId);
  });

  it("confirms class-wide calculation, prevents duplicate pending actions, and refreshes results", async () => {
    const user = userEvent.setup();
    let resolveCalculation;
    examinationResultsApi.calculateOverall.mockReturnValueOnce(new Promise((resolve) => {
      resolveCalculation = resolve;
    }));
    renderReview();
    await selectAdminScope(user);
    await user.click(await screen.findByRole("button", { name: "Calculate overall" }));
    const dialog = screen.getByRole("dialog", { name: "Confirm calculate overall" });
    const confirm = within(dialog).getByRole("button", { name: "Confirm" });
    await user.click(confirm);
    expect(confirm.disabled).toBe(true);
    expect(examinationResultsApi.calculateOverall).toHaveBeenCalledTimes(1);
    await user.click(confirm);
    expect(examinationResultsApi.calculateOverall).toHaveBeenCalledTimes(1);
    resolveCalculation({ data: [result()] });
    expect(await screen.findByText(/operation completed/i)).toBeTruthy();
  });

  it("recalculates one overall result through the individual backend endpoint", async () => {
    const user = userEvent.setup();
    renderReview();
    await selectAdminScope(user);
    await screen.findAllByText("75 / 100");
    await user.click(screen.getAllByRole("button", { name: "Recalculate" })[0]);
    const dialog = screen.getByRole("dialog", { name: "Confirm recalculate overall" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationResultsApi.calculateOverallLearner).toHaveBeenCalledWith(
      examinationId,
      classId,
      learnerId,
    ));
  });

  it("submits a calculated result and approves only after the backend reports submission", async () => {
    const user = userEvent.setup();
    let currentResult = result();
    examinationResultsApi.overallResults.mockImplementation(async () => page([currentResult]));
    examinationResultsApi.transition.mockImplementation(async (_exam, _classId, _record, action) => {
      currentResult = {
        ...currentResult,
        lifecycle_status: action === "submit" ? "SUBMITTED" : "APPROVED",
      };
      return { data: { action: action.toUpperCase() } };
    });
    renderReview();
    await selectAdminScope(user);

    await user.click((await screen.findAllByRole("button", { name: "submit" }))[0]);
    const submitDialog = screen.getByRole("dialog", { name: "Confirm submit" });
    const submitConfirm = within(submitDialog).getByRole("button", { name: "Confirm" });
    await waitFor(() => expect(submitConfirm.disabled).toBe(false));
    await user.click(submitConfirm);
    await waitFor(() => expect(examinationResultsApi.transition).toHaveBeenNthCalledWith(
      1, examinationId, classId, resultId, "submit", "",
    ));

    await user.click((await screen.findAllByRole("button", { name: "approve" }))[0]);
    const approveDialog = screen.getByRole("dialog", { name: "Confirm approve" });
    await user.click(within(approveDialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationResultsApi.transition).toHaveBeenNthCalledWith(
      2, examinationId, classId, resultId, "approve", "",
    ));
  });

  it("publishes only an approved result after confirmation and reports backend confirmation", async () => {
    const user = userEvent.setup();
    examinationResultsApi.overallResults.mockResolvedValue(page([result({ lifecycle_status: "APPROVED" })]));
    renderReview();
    await selectAdminScope(user);
    const publish = (await screen.findAllByRole("button", { name: "publish" }))[0];
    await user.click(publish);
    const dialog = screen.getByRole("dialog", { name: "Confirm publish" });
    expect(within(dialog).getByText(/authorized learners and guardians/i)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationResultsApi.transition).toHaveBeenCalledWith(
      examinationId, classId, resultId, "publish", "",
    ));
    expect(await screen.findByText(/backend confirmed publication/i)).toBeTruthy();
  });

  it("copies a subject-scoped read-only link for an assigned teacher", async () => {
    const user = userEvent.setup();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true, value: { writeText },
    });
    try {
      renderReview();
      await selectAdminScope(user);
      await user.click(await screen.findByRole("button", { name: "Copy link" }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(
        `examinationId=${examinationId}&classId=${classId}&subjectId=${subjectId}`,
      )));
      expect(await screen.findByText("Assigned-subject read-only link copied.")).toBeTruthy();
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
      else delete navigator.clipboard;
    }
  });

  it("requires a correction reason and confirms reopening withdraws publication", async () => {
    const user = userEvent.setup();
    examinationResultsApi.overallResults.mockResolvedValue(page([result({ lifecycle_status: "PUBLISHED" })]));
    examinationResultsApi.transition.mockResolvedValue({ data: { action: "REOPENED" } });
    renderReview();
    await selectAdminScope(user);
    await user.click((await screen.findAllByRole("button", { name: "reopen" }))[0]);
    const dialog = screen.getByRole("dialog", { name: "Reopen result for correction?" });
    const confirm = within(dialog).getByRole("button", { name: "Confirm" });
    expect(confirm.disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Reason for correction"), "Correct the paper assessment");
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    await waitFor(() => expect(examinationResultsApi.transition).toHaveBeenCalledWith(
      examinationId, classId, resultId, "reopen", "Correct the paper assessment",
    ));
    expect(await screen.findByText(/publication is withdrawn/i)).toBeTruthy();
  });

  it("blocks submission of the same version after reopening until a fresh calculation exists", async () => {
    const user = userEvent.setup();
    examinationResultsApi.overallResults.mockResolvedValue(page([result({ version_number: 4 })]));
    examinationResultsApi.history.mockResolvedValue({
      data: [{ action: "REOPENED", version_number: 4 }],
      meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
    });
    renderReview();
    await selectAdminScope(user);
    await user.click((await screen.findAllByRole("button", { name: "submit" }))[0]);
    const dialog = screen.getByRole("dialog", { name: "Confirm submit" });
    expect(await within(dialog).findByText(/Recalculate it before submitting/i)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Confirm" }).disabled).toBe(true);
    expect(examinationResultsApi.history).toHaveBeenCalledWith(
      examinationId, classId, resultId, "lifecycle", 1,
    );
    expect(examinationResultsApi.transition).not.toHaveBeenCalled();
  });

  it("displays provisional and stale states without approval or publication actions", async () => {
    const user = userEvent.setup();
    examinationResultsApi.overallResults.mockResolvedValue(page([result({
      lifecycle_status: "SUBMITTED", calculation_status: "INCOMPLETE", stale: true,
      earned_marks: null, maximum_marks: null, percentage: null,
      blockers: [{ code: "PAPER_NOT_SUBMITTED", paper_id: "paper-id" }],
    })]));
    renderReview();
    await selectAdminScope(user);
    expect((await screen.findAllByText("Stale")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "publish" })).toBeNull();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("shows result-version source breakdown and surfaces lifecycle API conflicts", async () => {
    const user = userEvent.setup();
    examinationResultsApi.overallResults.mockResolvedValue(page([result({ lifecycle_status: "SUBMITTED" })]));
    examinationResultsApi.history.mockResolvedValue({ data: [{
      version_number: 2, recorded_at: "2026-10-10T09:00:00Z", recorded_by: "admin-id",
      snapshot: {
        algorithm: "weighted-paper-marks-v1", calculation_status: "COMPLETE",
        earned_marks: "75", maximum_marks: "100", percentage: "75.00",
        learner_id: learnerId, blockers: [], sources: [source],
      },
    }], meta: { page: 1, limit: 20, total: 1, total_pages: 1 } });
    examinationResultsApi.transition.mockRejectedValueOnce({ message: "Result calculation is stale" });
    renderReview();
    await selectAdminScope(user);
    await user.click((await screen.findAllByRole("button", { name: "Details & history" }))[0]);
    expect(await screen.findByText("Calculation version 2")).toBeTruthy();
    expect(screen.getByText("weighted-paper-marks-v1")).toBeTruthy();
    expect(screen.getAllByText(/75 \/ 100/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Close history" }));
    await user.click((await screen.findAllByRole("button", { name: "approve" }))[0]);
    const dialog = screen.getByRole("dialog", { name: "Confirm approve" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(within(dialog).getByRole("alert").textContent).toContain("Result calculation is stale");
  });
});

describe("assigned teacher result view", () => {
  it("loads only the linked assigned-subject result and keeps lifecycle controls unavailable", async () => {
    useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"] });
    renderReview(`/result-review?examinationId=${examinationId}&classId=${classId}&subjectId=${subjectId}`);
    expect(await screen.findByRole("heading", { name: "Assigned subject results", level: 1 })).toBeTruthy();
    expect((await screen.findAllByText("75.00%")).length).toBeGreaterThan(0);
    expect(examinationResultsApi.subjectResults).toHaveBeenCalledWith(examinationId, classId, subjectId, 1);
    expect(examinationResultsApi.overallResults).not.toHaveBeenCalled();
    expect(examinationResultsApi.readiness).not.toHaveBeenCalled();
    expect(examinationsApi.list).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "submit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "publish" })).toBeNull();
    await userEvent.setup().click((await screen.findAllByRole("button", { name: "Details & history" }))[0]);
    expect(await screen.findByRole("button", { name: "Calculation versions" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lifecycle events" })).toBeNull();
  });

  it("requires role authorization for result routes", async () => {
    useAuth.mockReturnValue({ isAuthenticated: true, role: "teacher", roles: ["teacher"] });
    const renderProtected = (roles) => render(
      <MemoryRouter initialEntries={["/result-review"]}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={roles} />}>
            <Route path="/result-review" element={<p>Protected result screen</p>} />
          </Route>
          <Route path="/unauthorized" element={<p>Access denied</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const teacher = renderProtected(["admin", "teacher"]);
    expect(screen.getByText("Protected result screen")).toBeTruthy();
    teacher.unmount();
    useAuth.mockReturnValue({ isAuthenticated: true, role: "invigilator", roles: ["invigilator"] });
    renderProtected(["admin", "teacher"]);
    expect(screen.getByText("Access denied")).toBeTruthy();
  });

  it("shows assigned-results navigation to teachers but not result-management navigation", () => {
    useAuth.mockReturnValue({
      role: "teacher", roles: ["teacher"], user: { email: "teacher@example.test" }, logout: vi.fn(),
    });
    render(<MemoryRouter><Sidebar open /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Assigned results/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Result review" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Examinations" })).toBeNull();
  });
});

describe("published learner and guardian results", () => {
  it("uses the current learner identity and displays only published result fields returned by the API", async () => {
    useAuth.mockReturnValue({ role: "learner", roles: ["learner"] });
    learnerPortalApi.published.mockResolvedValue({
      data: [{
        result_record_id: resultId, record_type: "SUBJECT_EXAM", examination_id: examinationId,
        class_id: classId, examination_subject_id: subjectId, earned_marks: "75",
        maximum_marks: "100", percentage: "75.00", version_number: 2,
        published_at: "2026-10-10T09:00:00Z",
      }],
      meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
    });
    renderPortal();
    expect(await screen.findByText("Ada Lovelace")).toBeTruthy();
    expect((await screen.findAllByText("75 / 100")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("75.00%").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Version 2").length).toBeGreaterThan(0);
    expect(learnerPortalApi.published).toHaveBeenCalledWith(learnerId, 1);
    expect(screen.queryByText(/grade/i)).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getAllByText("75.00%").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Cards" }));
    expect(screen.getByText("75.00%")).toBeTruthy();
    expect(learnerPortalApi.published).toHaveBeenCalledTimes(1);
  });

  it("lets a guardian choose only a backend-authorized linked learner", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ role: "parent", roles: ["parent"] });
    const secondLearnerId = "88888888-8888-4888-8888-888888888888";
    learnerPortalApi.guardianLearners.mockResolvedValue({
      data: [
        { id: learnerId, admission_number: "A-001", first_name: "Ada", last_name: "Lovelace", display_name: "Ada Lovelace" },
        { id: secondLearnerId, admission_number: "A-002", first_name: "Grace", last_name: "Hopper", display_name: "Grace Hopper" },
      ],
      meta: { page: 1, limit: 100, total: 2, total_pages: 1 },
    });
    learnerPortalApi.published.mockImplementation(async (id) => ({
      data: [{
        result_record_id: `${id}-result`, record_type: "EXAMINATION",
        examination_id: examinationId, class_id: classId,
        earned_marks: id === learnerId ? "75" : "81", maximum_marks: "100",
        percentage: id === learnerId ? "75.00" : "81.00", version_number: 1,
        published_at: "2026-10-10T09:00:00Z",
      }],
      meta: { page: 1, limit: 20, total: 1, total_pages: 1 },
    }));
    renderPortal();
    const selector = await screen.findByLabelText("Select learner");
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
    expect(learnerPortalApi.guardianMe).toHaveBeenCalledTimes(1);
    expect(learnerPortalApi.guardianLearners).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(await screen.findAllByText("75 / 100")).not.toHaveLength(0);
    expect(learnerPortalApi.published).toHaveBeenCalledWith(learnerId, 1);
    await user.selectOptions(selector, secondLearnerId);
    expect(await screen.findAllByText("81 / 100")).not.toHaveLength(0);
    expect(learnerPortalApi.published).toHaveBeenCalledWith(secondLearnerId, 1);
    expect(screen.queryByLabelText(/learner id/i)).toBeNull();
  });

  it("does not request published results when no verified linked learners are returned", async () => {
    useAuth.mockReturnValue({ role: "parent", roles: ["parent"] });
    renderPortal();
    expect(await screen.findByText(/No active learners with a verified relationship/)).toBeTruthy();
    expect(learnerPortalApi.published).not.toHaveBeenCalled();
  });

  it("does not retain linked results when relationship discovery is denied", async () => {
    useAuth.mockReturnValue({ role: "parent", roles: ["parent"] });
    learnerPortalApi.guardianLearners.mockRejectedValue({
      response: { data: { error: "Guardian relationship is no longer active" } },
    });
    renderPortal();
    expect(await screen.findByText("Guardian relationship is no longer active")).toBeTruthy();
    expect(learnerPortalApi.published).not.toHaveBeenCalled();
  });

  it("shows an empty state when the learner has no published results", async () => {
    useAuth.mockReturnValue({ role: "learner", roles: ["learner"] });
    renderPortal();
    expect(await screen.findByText("No published results are available.")).toBeTruthy();
  });
});
