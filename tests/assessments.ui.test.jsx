import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import App from "../src/App.jsx";
import AssessmentWorkspace from "../src/features/assessments/AssessmentWorkspace.jsx";
import AssessmentManagement from "../src/features/assessments/AssessmentManagement.jsx";
import PaperAssessment from "../src/features/assessments/PaperAssessment.jsx";
import { assessmentsApi } from "../src/api/assessments.api.js";
import { examinationsApi } from "../src/api/examinations.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({
  useAuth: vi.fn(),
  AuthProvider: ({ children }) => children,
}));
vi.mock("../src/api/assessments.api.js", () => ({
  assessmentsApi: {
    assignedPapers: vi.fn(), schoolPapers: vi.fn(), roster: vi.fn(), saveDraft: vi.fn(), saveBatch: vi.fn(),
    submitPaper: vi.fn(), reopenPaper: vi.fn(), status: vi.fn(),
    submissionHistory: vi.fn(), assessmentHistory: vi.fn(),
  },
}));
vi.mock("../src/api/examinations.api.js", () => ({
  examinationsApi: {
    get: vi.fn(), papers: vi.fn(), list: vi.fn(), classes: vi.fn(),
  },
}));

const examinationId = "11111111-1111-4111-8111-111111111111";
const classId = "22222222-2222-4222-8222-222222222222";
const subjectId = "33333333-3333-4333-8333-333333333333";
const paperId = "44444444-4444-4444-8444-444444444444";
const learnerA = "55555555-5555-4555-8555-555555555555";
const learnerB = "66666666-6666-4666-8666-666666666666";
const paper = {
  id: paperId, examination_id: examinationId, class_id: classId,
  examination_subject_id: subjectId, paper_code: "P1", title: "Written paper",
  maximum_marks: "100", display_order: 1,
};
const learnerRows = [
  { learner_id: learnerA, admission_number: "A-001", first_name: "Ada", last_name: "Lovelace", assessment_outcome: null },
  { learner_id: learnerB, admission_number: "A-002", first_name: "Grace", last_name: "Hopper", assessment_outcome: "ASSESSED", marks_obtained: "75", reason: null },
];
const page = (data, total = data.length) => ({
  data,
  meta: { page: 1, limit: 100, total, total_pages: Math.ceil(total / 100) },
});
const status = (changes = {}) => ({
  id: "status-id", examination_id: examinationId, class_id: classId,
  paper_id: paperId, status: "DRAFT", roster_count: 2, assessment_count: 1,
  resolved_count: 1, incomplete_count: 0, missing_count: 1, is_complete: false,
  ...changes,
});
const schoolPaper = {
  paper_id: paperId, examination_id: examinationId, class_id: classId,
  examination_subject_id: subjectId, subject_id: "77777777-7777-4777-8777-777777777777",
  paper_code: "P1", paper_title: "Written paper", configured_maximum_marks: "100",
  examination_title: "Term 1 examination", class_name: "Grade 5 A",
  subject_name: "Mathematics", status: "SUBMITTED", roster_count: 2,
  assessment_count: 2, resolved_count: 2, incomplete_count: 0,
  missing_count: 0, is_complete: true, submitted_at: "2026-10-10T09:00:00Z",
};
const assignedPaper = {
  examination_id: examinationId, examination_title: "Term 1 examination",
  examination_starts_on: "2026-10-01", examination_ends_on: "2026-10-10",
  examination_status: "ACTIVE", class_id: classId, class_name: "Grade 5 A",
  examination_subject_id: subjectId, subject_id: "77777777-7777-4777-8777-777777777777",
  subject_code: "MATH", subject_name: "Mathematics", paper_id: paperId,
  paper_code: "P1", paper_title: "Written paper", maximum_marks: "100",
  submission_status: "DRAFT", submitted_at: null, reopened_at: null,
};

const paperPath = `/assessments/examinations/${examinationId}/classes/${classId}/subjects/${subjectId}/papers/${paperId}?className=Grade%205%20A&subjectName=Mathematics`;

function renderPaper(path = paperPath) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId" element={<PaperAssessment />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

function renderWorkspace(path = "/assessments") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/assessments" element={<AssessmentWorkspace />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

function renderManagement(path = "/assessment-management") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/assessment-management" element={<AssessmentManagement />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"], user: { email: "teacher@example.test" } });
  examinationsApi.get.mockResolvedValue({ data: { id: examinationId, title: "Term 1 examination" } });
  examinationsApi.papers.mockResolvedValue(page([paper]));
  examinationsApi.list.mockResolvedValue(page([{ id: examinationId, title: "Term 1 examination" }]));
  examinationsApi.classes.mockResolvedValue(page([{ class_id: classId, class_name: "Grade 5 A" }]));
  assessmentsApi.roster.mockResolvedValue(page(learnerRows));
  assessmentsApi.assignedPapers.mockResolvedValue(page([assignedPaper]));
  assessmentsApi.status.mockResolvedValue({ data: status() });
  assessmentsApi.saveDraft.mockResolvedValue({ data: { assessment_outcome: "NOT_ASSESSED" } });
  assessmentsApi.saveBatch.mockResolvedValue({ data: [] });
  assessmentsApi.submitPaper.mockResolvedValue({ data: status({ status: "SUBMITTED" }) });
  assessmentsApi.schoolPapers.mockResolvedValue(page([schoolPaper]));
  assessmentsApi.submissionHistory.mockResolvedValue({ data: [] });
  assessmentsApi.assessmentHistory.mockResolvedValue(page([]));
  assessmentsApi.reopenPaper.mockResolvedValue({ data: status({ status: "REOPENED" }) });
});
afterEach(cleanup);

describe("teacher assessment workflow", () => {
  it("loads assigned papers, displays separate statuses and opens the scoped paper workspace", async () => {
    const user = userEvent.setup();
    const submittedPaper = {
      ...assignedPaper,
      paper_id: "88888888-8888-4888-8888-888888888888",
      paper_code: "P2",
      paper_title: "Oral paper",
      submission_status: "SUBMITTED",
      submitted_at: "2026-10-10T09:00:00Z",
    };
    const reopenedPaper = {
      ...assignedPaper,
      paper_id: "99999999-9999-4999-8999-999999999999",
      paper_code: "P3",
      paper_title: "Practical paper",
      submission_status: "REOPENED",
      reopened_at: "2026-10-11T09:00:00Z",
      reopen_reason: "Approved correction",
    };
    assessmentsApi.assignedPapers.mockResolvedValue(page([
      assignedPaper, submittedPaper, reopenedPaper,
    ], 3));
    renderWorkspace();

    expect(await screen.findAllByText("Term 1 examination")).toHaveLength(3);
    expect(assessmentsApi.assignedPapers).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(screen.getAllByText("Examination ACTIVE")).toHaveLength(3);
    expect(screen.getByText(/Approved correction/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Enter assessments" }).getAttribute("href"))
      .toContain(`/assessments/examinations/${examinationId}/classes/${classId}/subjects/${subjectId}/papers/${paperId}`);

    await user.selectOptions(screen.getByLabelText("Paper submission status"), "SUBMITTED");
    expect(screen.getByRole("link", { name: "View submitted paper" })).toBeTruthy();
    expect(screen.queryByText("Practical paper")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Paper submission status"), "REOPENED");
    expect(screen.getByRole("link", { name: "Correct reopened paper" })).toBeTruthy();
  });

  it("shows assigned-paper loading, empty and API error states", async () => {
    assessmentsApi.assignedPapers.mockResolvedValueOnce(page([]));
    const { unmount } = renderWorkspace();
    expect(await screen.findByText("No currently assigned papers")).toBeTruthy();
    unmount();
    assessmentsApi.assignedPapers.mockRejectedValueOnce({
      response: { data: { error: "Assignment access was denied" } },
    });
    renderWorkspace();
    expect(await screen.findByText("Assignment access was denied")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("locks only pending learners during mark entry", async () => {
    assessmentsApi.roster.mockResolvedValue(page([{ ...learnerRows[0], fee_cleared: false }, learnerRows[1]]));
    renderPaper();
    await screen.findByText("Fee clearance pending");
    expect(screen.getByLabelText("Assessment outcome for A-001").disabled).toBe(true);
    expect(screen.getByLabelText("Marks for A-002").disabled).toBe(false);
  });

  it("restores the backend roster and saves a single exempt outcome with its required reason", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderPaper();
    queryClient.setQueryData(["result-review", "readiness", examinationId, classId], { stale: false });
    queryClient.setQueryData(["assigned-papers", 1], page([assignedPaper]));
    await screen.findByRole("heading", { name: "Written paper" });
    expect(screen.getByLabelText("Marks for A-002")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Assessment outcome for A-001"), "NOT_ASSESSED");
    await user.type(screen.getByLabelText("Reason for A-001"), "Approved exemption");
    await user.click(screen.getAllByRole("button", { name: "Save learner" })[0]);
    await waitFor(() => expect(assessmentsApi.saveDraft).toHaveBeenCalledWith(
      examinationId, classId, subjectId, paperId, learnerA,
      { assessment_outcome: "NOT_ASSESSED", marks_obtained: null, reason: "Approved exemption" },
    ));
    await waitFor(() => expect(queryClient.getQueryState(["result-review", "readiness", examinationId, classId]).isInvalidated).toBe(true));
    expect(queryClient.getQueryState(["assigned-papers", 1]).isInvalidated).toBe(true);
  });

  it("saves all edited learners atomically and preserves numeric precision", async () => {
    const user = userEvent.setup();
    renderPaper();
    await screen.findByRole("heading", { name: "Written paper" });
    await user.type(screen.getByLabelText("Marks for A-001"), "88.75");
    await user.selectOptions(screen.getByLabelText("Assessment outcome for A-002"), "ABSENT");
    await user.click(screen.getByRole("button", { name: "Save all drafts (2)" }));
    await waitFor(() => expect(assessmentsApi.saveBatch).toHaveBeenCalledWith(
      examinationId, classId, subjectId, paperId,
      { entries: [
        { learner_id: learnerA, assessment_outcome: "ASSESSED", marks_obtained: 88.75, reason: null },
        { learner_id: learnerB, assessment_outcome: "ABSENT", marks_obtained: 0, reason: null },
      ] },
    ));
    expect(assessmentsApi.saveDraft).not.toHaveBeenCalled();
  });

  it("keeps batch changes after a backend validation failure and identifies the learner", async () => {
    const user = userEvent.setup();
    assessmentsApi.saveBatch.mockRejectedValueOnce({
      response: { data: { error: `Learner ${learnerB}: Marks must be between 0 and 100` } },
    });
    renderPaper();
    await screen.findByRole("heading", { name: "Written paper" });
    await user.type(screen.getByLabelText("Marks for A-001"), "30");
    await user.clear(screen.getByLabelText("Marks for A-002"));
    await user.type(screen.getByLabelText("Marks for A-002"), "90");
    await user.click(screen.getByRole("button", { name: "Save all drafts (2)" }));
    expect(assessmentsApi.saveBatch).toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toContain("A-002 · Grace Hopper");
    expect(screen.getByLabelText("Marks for A-001").value).toBe("30");
    expect(screen.getByLabelText("Marks for A-002").value).toBe("90");
  });

  it("confirms submission, shows completeness and refreshes the locked status on success", async () => {
    const user = userEvent.setup();
    assessmentsApi.status
      .mockResolvedValueOnce({ data: status({ roster_count: 2, resolved_count: 2, missing_count: 0, is_complete: true }) })
      .mockResolvedValue({ data: status({ status: "SUBMITTED", roster_count: 2, resolved_count: 2, missing_count: 0, is_complete: true, submitted_at: "2026-10-10T09:00:00Z" }) });
    const { queryClient } = renderPaper();
    queryClient.setQueryData(["assigned-papers", 1], page([assignedPaper]));
    await screen.findByRole("heading", { name: "Written paper" });
    await user.click(screen.getByRole("button", { name: "Submit paper" }));
    const dialog = screen.getByRole("dialog", { name: "Submit paper assessments?" });
    expect(within(dialog).getAllByText("2", { selector: "dd" })).toHaveLength(2);
    await user.click(within(dialog).getByRole("button", { name: "Confirm submission" }));
    await waitFor(() => expect(assessmentsApi.submitPaper).toHaveBeenCalledWith(examinationId, classId, subjectId, paperId));
    expect(await screen.findByText(/Teacher editing is locked/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Save all drafts/ })).toBeNull();
    expect(queryClient.getQueryState(["assigned-papers", 1]).isInvalidated).toBe(true);
  });

  it("shows submission conflicts without discarding changes or allowing a submitted edit", async () => {
    const user = userEvent.setup();
    assessmentsApi.submitPaper.mockRejectedValueOnce({
      response: { data: { error: "Incomplete assessments prevent paper submission" } },
    });
    renderPaper();
    await screen.findByRole("heading", { name: "Written paper" });
    await user.click(screen.getByRole("button", { name: "Submit paper" }));
    const dialog = screen.getByRole("dialog", { name: "Submit paper assessments?" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm submission" }));
    expect(await within(dialog).findByText("Incomplete assessments prevent paper submission")).toBeTruthy();
    expect(assessmentsApi.status).toHaveBeenCalled();
  });

  it("keeps submitted assessments read-only while retaining learner history access", async () => {
    const user = userEvent.setup();
    assessmentsApi.status.mockResolvedValue({ data: status({ status: "SUBMITTED", submitted_at: "2026-10-10T09:00:00Z" }) });
    assessmentsApi.assessmentHistory.mockResolvedValue(page([{
      id: "history-id", previous_outcome: null, new_outcome: "ASSESSED",
      new_marks: "75", new_maximum_marks: "100", actor_user_id: "actor-id",
      reason: "Draft mark entry", changed_at: "2026-10-09T08:00:00Z",
    }]));
    renderPaper();
    await screen.findByRole("heading", { name: "Written paper" });
    expect(screen.getByLabelText("Assessment outcome for A-001").disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Submit paper" })).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "History" })[0]);
    expect(await screen.findByText(/Draft mark entry/)).toBeTruthy();
    expect(assessmentsApi.assessmentHistory).toHaveBeenCalledWith(
      examinationId, classId, paperId, learnerA, { page: 1, limit: 100 },
    );
  });

  it("warns before leaving with unsaved changes and shows the assigned-paper directory", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPaper();
    await screen.findByRole("heading", { name: "Written paper" });
    await user.type(screen.getByLabelText("Marks for A-001"), "40");
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    confirm.mockRestore();
    cleanup();

    renderWorkspace();
    expect(await screen.findByText("Term 1 examination")).toBeTruthy();
    expect(screen.queryByLabelText("Assigned paper link")).toBeNull();
    expect(screen.getByRole("link", { name: "Enter assessments" })).toBeTruthy();
  });

  it("shows loading, backend failure and empty-roster states", async () => {
    let resolveRoster;
    assessmentsApi.roster.mockReturnValueOnce(new Promise((resolve) => { resolveRoster = resolve; }));
    renderPaper();
    expect(screen.getByRole("status").textContent).toContain("Loading assigned paper");
    resolveRoster(page(learnerRows));
    await screen.findByRole("heading", { name: "Written paper" });
    cleanup();

    examinationsApi.papers.mockRejectedValueOnce({ response: { data: { error: "Assigned examination paper not found" } } });
    renderPaper();
    expect((await screen.findByRole("alert")).textContent).toContain("Assigned examination paper not found");
    cleanup();

    assessmentsApi.roster.mockResolvedValueOnce(page([]));
    assessmentsApi.status.mockResolvedValueOnce({ data: status({ roster_count: 0, assessment_count: 0, resolved_count: 0, missing_count: 0 }) });
    renderPaper();
    expect(await screen.findByText("No learners on this examination roster")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit paper" }).disabled).toBe(true);
  });
});

describe("administrator assessment management", () => {
  it("filters server-side by status and renders only returned school-wide status data", async () => {
    const user = userEvent.setup();
    renderManagement();
    await screen.findByText("Term 1 examination · Grade 5 A · Mathematics");
    expect(examinationsApi.list).toHaveBeenCalledWith({workflow: "CLASS", page: 1, limit: 100});
    await user.selectOptions(screen.getByLabelText("Status"), "SUBMITTED");
    await waitFor(() => expect(assessmentsApi.schoolPapers).toHaveBeenLastCalledWith({
      page: 1, limit: 100, status: "SUBMITTED",
    }));
    expect(screen.getByText(/Ready for submission/)).toBeTruthy();
    expect(screen.getAllByText("Submitted")).toHaveLength(2);
  });

  it("filters by examination and class on the server and subject on the returned page", async () => {
    const user = userEvent.setup();
    const otherSubjectPaper = {
      ...schoolPaper,
      paper_id: "88888888-8888-4888-8888-888888888888",
      subject_id: "99999999-9999-4999-8999-999999999999",
      subject_name: "Science",
      paper_title: "Science paper",
      status: "DRAFT",
    };
    assessmentsApi.schoolPapers.mockResolvedValue(page([schoolPaper, otherSubjectPaper], 2));
    renderManagement();
    await screen.findByRole("heading", { name: "Written paper" });
    await user.selectOptions(screen.getByLabelText("Examination"), examinationId);
    await waitFor(() => expect(examinationsApi.classes).toHaveBeenCalledWith(examinationId, { page: 1, limit: 100 }));
    await user.selectOptions(await screen.findByLabelText("Class"), classId);
    await waitFor(() => expect(assessmentsApi.schoolPapers).toHaveBeenLastCalledWith({
      page: 1, limit: 100, examinationId, classId,
    }));
    await user.selectOptions(screen.getByLabelText("Subject on this page"), schoolPaper.subject_id);
    expect(screen.getByRole("heading", { name: "Written paper" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Science paper" })).toBeNull();
  });

  it("copies a direct, assignment-checked paper link for sharing with the teacher", async () => {
    const user = userEvent.setup();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      renderManagement();
      await screen.findByRole("heading", { name: "Written paper" });
      await user.click(screen.getByRole("button", { name: "Copy teacher link" }));
      expect((await screen.findByRole("status")).textContent).toContain("Direct paper link copied");
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining(
        `/assessments/examinations/${examinationId}/classes/${classId}/subjects/${subjectId}/papers/${paperId}?className=Grade+5+A&subjectName=Mathematics`,
      ));
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
      else delete navigator.clipboard;
    }
  });

  it("reads append-only submission history and reopens only with a reason", async () => {
    const user = userEvent.setup();
    assessmentsApi.submissionHistory.mockResolvedValue({ data: [{
      id: "event-id", event_type: "SUBMITTED", actor_user_id: "teacher-account",
      reason: null, occurred_at: "2026-10-10T09:00:00Z",
    }] });
    renderManagement();
    await screen.findByText("Term 1 examination · Grade 5 A · Mathematics");
    await user.click(screen.getByRole("button", { name: "Submission history" }));
    expect(await screen.findByText("Actor ID: teacher-account")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close" }));

    await user.click(screen.getByRole("button", { name: "Reopen" }));
    const dialog = screen.getByRole("dialog", { name: "Reopen submitted paper?" });
    const confirm = within(dialog).getByRole("button", { name: "Confirm reopen" });
    expect(confirm.disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Reason for reopening"), "Corrected roster record");
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    await waitFor(() => expect(assessmentsApi.reopenPaper).toHaveBeenCalledWith(
      examinationId, classId, paperId, { reason: "Corrected roster record" },
    ));
  });

  it("preserves the reopen reason and shows backend errors", async () => {
    const user = userEvent.setup();
    assessmentsApi.reopenPaper.mockRejectedValueOnce({ response: { data: { error: "Reopen conflict" } } });
    renderManagement();
    await screen.findByText("Term 1 examination · Grade 5 A · Mathematics");
    await user.click(screen.getByRole("button", { name: "Reopen" }));
    const dialog = screen.getByRole("dialog", { name: "Reopen submitted paper?" });
    const reason = within(dialog).getByLabelText("Reason for reopening");
    await user.type(reason, "Approved correction");
    await user.click(within(dialog).getByRole("button", { name: "Confirm reopen" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("Reopen conflict");
    expect(reason.value).toBe("Approved correction");
  });
});

describe("assessment role access", () => {
  it("routes teachers to assigned-paper discovery and directly into their paper workspace", async () => {
    const auth = {
      isAuthenticated: true,
      isLoading: false,
      role: "teacher",
      roles: ["teacher"],
      user: { email: "teacher@example.test" },
      logout: vi.fn(),
    };
    useAuth.mockReturnValue(auth);
    const renderAppAt = (path) => {
      window.history.pushState({}, "", path);
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      return render(
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>,
      );
    };

    const dashboard = renderAppAt("/assessments");
    expect(await screen.findByRole("heading", { name: "My assessments" })).toBeTruthy();
    await waitFor(() => expect(assessmentsApi.assignedPapers).toHaveBeenCalledWith({ page: 1, limit: 20 }));
    dashboard.unmount();

    renderAppAt(paperPath);
    expect(await screen.findByRole("heading", { name: "Written paper" })).toBeTruthy();
  });

  it("shows the teacher workspace to teacher roles and admin monitoring to administrator roles", () => {
    useAuth.mockReturnValue({
      role: "teacher", roles: ["teacher", "admin"], user: { email: "dual-role@example.test" },
      logout: vi.fn(),
    });
    render(
      <MemoryRouter>
        <Sidebar open={false} collapsed={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /My assessments/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Assessment management/ })).toBeTruthy();
  });

  it("blocks learner access to protected assessment routes", () => {
    useAuth.mockReturnValue({
      isAuthenticated: true, isLoading: false, role: "learner", roles: ["learner"],
    });
    render(
      <MemoryRouter initialEntries={["/assessments"]}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={["teacher", "TEACHER"]} />}>
            <Route path="/assessments" element={<div>Teacher workspace</div>} />
          </Route>
          <Route path="/unauthorized" element={<div>Unauthorized</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Unauthorized")).toBeTruthy();
  });
});

it("jumps to marks without losing drafts or changing the saved completion count", async () => {
  const user = userEvent.setup();
  renderPaper();
  const first = await screen.findByLabelText("Marks for A-001");
  await user.type(first, "42");
  screen.getByText("Paper percentage preview 42%");
  await user.type(screen.getByLabelText("Find a learner on this page"), "Hopper{Enter}");
  expect(document.activeElement).toBe(screen.getByLabelText("Marks for A-002"));
  expect(first.value).toBe("42");
  expect(screen.getByRole("progressbar", { name: "Resolved assessments" }).value).toBe(1);
  expect(assessmentsApi.saveDraft).not.toHaveBeenCalled();
});

it("skips a learner awaiting clearance when moving to the next editable mark", async () => {
  const user = userEvent.setup();
  assessmentsApi.roster.mockResolvedValue(page([
    learnerRows[0],
    { ...learnerRows[1], fee_cleared: false },
    { ...learnerRows[0], learner_id: "third", admission_number: "A-003" },
  ]));
  renderPaper();
  await user.type(await screen.findByLabelText("Marks for A-001"), "0{Enter}");
  expect(screen.getByLabelText("Marks for A-002").disabled).toBe(true);
  expect(document.activeElement).toBe(screen.getByLabelText("Marks for A-003"));
  screen.getByText("Paper percentage preview 0%");
});

it("keeps legacy finance bookmarks behind the administrator boundary", async () => {
  useAuth.mockReturnValue({
    isAuthenticated: true, isLoading: false, role: "teacher", roles: ["teacher"],
    user: { id: "teacher" }, logout: vi.fn(),
  });
  window.history.pushState({}, "", "/exam-fees/42");
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  await waitFor(() => expect(window.location.pathname).toBe("/unauthorized"));
});
