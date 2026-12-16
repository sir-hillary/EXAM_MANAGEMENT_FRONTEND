import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import SchedulingPage from "../src/features/scheduling/SchedulingPage.jsx";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import { schedulingApi } from "../src/api/scheduling.api.js";
import { examinationsApi } from "../src/api/examinations.api.js";
import { academicApi } from "../src/api/academic.api.js";
import { teachingApi } from "../src/api/teaching.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/scheduling.api.js", () => ({ schedulingApi: {
  classes: vi.fn(), timetables: vi.fn(), timetable: vi.fn(),
  timetableEntries: vi.fn(), timetableConflicts: vi.fn(),
  sessions: vi.fn(), session: vi.fn(),
  createTimetable: vi.fn(), updateTimetable: vi.fn(), saveTimetableEntry: vi.fn(),
  deleteTimetableEntry: vi.fn(), publishTimetable: vi.fn(), reopenTimetable: vi.fn(),
} }));
vi.mock("../src/api/examinations.api.js", () => ({ examinationsApi: { list: vi.fn() } }));
vi.mock("../src/api/academic.api.js", () => ({ academicApi: { terms: vi.fn() } }));
vi.mock("../src/api/teaching.api.js", () => ({ teachingApi: { offerings: vi.fn(), teachers: vi.fn() } }));
vi.mock("../src/api", () => ({
  communicationsApi: { unreadCount: vi.fn().mockResolvedValue({ data: { unread_count: 0 } }) },
}));

const adminUser = { id: "admin-1", email: "admin@example.test", display_name: "Ada Admin", role: "admin" };
const teacherUser = { id: "teacher-1", email: "teacher@example.test", display_name: "Tess Teacher", role: "teacher" };
const learnerUser = { id: "learner-1", email: "learner@example.test", display_name: "Leo Learner", role: "learner" };
const guardianUser = { id: "guardian-1", email: "guardian@example.test", display_name: "Gia Guardian", role: "parent" };

const pageOf = (data, total = data.length, page = 1, totalPages = 1) => ({
  data,
  meta: { page, limit: 20, total, total_pages: totalPages },
});

const timetableRow = {
  id: "tt-1", class_id: "class-1", class_name: "Grade 1A", status: "PUBLISHED",
  term_id: "term-1", academic_year_id: "year-1",
  effective_from: "2026-09-01", effective_to: null, entry_count: 2,
};
const timetableDetail = {
  ...timetableRow,
  entries: [
    { id: "entry-1", day_of_week: 1, period: 1, start_time: "08:00:00", end_time: "09:00:00", subject_name: "Mathematics", subject_id: "sub-1", teacher_name: "Tess Teacher", venue: "Room 1" },
    { id: "entry-2", day_of_week: 2, period: 2, start_time: "10:00:00", end_time: "11:00:00", subject_name: "English", subject_id: "sub-2", teacher_name: "Tess Teacher", venue: "Room 2" },
  ],
};
const draftTimetableDetail = {
  ...timetableDetail,
  status: "DRAFT",
  effective_to: "2026-12-31",
};
const sessionRow = {
  id: "session-1", examination_id: "exam-1", class_id: "class-1", paper_id: "paper-123456",
  starts_at: "2026-10-05T09:00:00+00:00", ends_at: "2026-10-05T11:00:00+00:00",
  duration_minutes: 120, location: "Hall A", status: "PUBLISHED",
};

function mockReads({ rosterSource = "SNAPSHOT" } = {}) {
  schedulingApi.classes.mockResolvedValue(pageOf([
    { id: "class-1", name: "Grade 1A", academic_year_id: "year-1" },
  ]));
  academicApi.terms.mockResolvedValue(pageOf([{ id: "term-1", name: "Term 1" }]));
  teachingApi.offerings.mockResolvedValue(pageOf([
    { id: "alloc-1", subject_id: "sub-1", subject_name: "Mathematics", subject_code: "MATH" },
  ]));
  teachingApi.teachers.mockResolvedValue(pageOf([
    { id: "teacher-9", first_name: "Grace", last_name: "Hopper" },
  ]));
  schedulingApi.createTimetable.mockResolvedValue(draftTimetableDetail);
  schedulingApi.updateTimetable.mockResolvedValue(draftTimetableDetail);
  schedulingApi.saveTimetableEntry.mockResolvedValue(timetableDetail.entries[0]);
  schedulingApi.deleteTimetableEntry.mockResolvedValue({ message: "Timetable entry removed" });
  schedulingApi.publishTimetable.mockResolvedValue({ ...timetableDetail, status: "PUBLISHED" });
  schedulingApi.reopenTimetable.mockResolvedValue({ ...timetableDetail, status: "REOPENED" });
  schedulingApi.timetables.mockResolvedValue(pageOf([timetableRow]));
  schedulingApi.timetable.mockResolvedValue(timetableDetail);
  schedulingApi.timetableConflicts.mockResolvedValue({
    timetable_id: "tt-1",
    class_conflicts: [],
    teacher_conflicts: [{ entry_id: "entry-2", other_timetable_id: "tt-2" }],
    ineffective_assignments: [],
  });
  schedulingApi.sessions.mockResolvedValue(pageOf([sessionRow]));
  schedulingApi.session.mockResolvedValue({
    ...sessionRow,
    invigilators: [{ teacher_id: "teacher-1", teacher_name: "Tess Teacher" }],
    learners: [
      { learner_id: "learner-9", admission_number: "ADM-01", first_name: "Amina", last_name: "Otieno" },
    ],
    roster_source: rosterSource,
  });
  examinationsApi.list.mockResolvedValue(pageOf([
    { id: "exam-1", title: "Midterm examinations" },
  ]));
}

function renderScheduling(path = "/scheduling") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <SchedulingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderGuardedScheduling(authValue) {
  useAuth.mockReturnValue(authValue);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/scheduling"]}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"]} />}>
            <Route path="/scheduling" element={<SchedulingPage />} />
          </Route>
          <Route path="/unauthorized" element={<p>Unauthorized destination</p>} />
          <Route path="/login" element={<p>Login destination</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
});

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({
    user: adminUser, role: "admin", roles: ["admin"],
    isAuthenticated: true, isLoading: false, logout: vi.fn(),
  });
  mockReads();
});

afterEach(() => cleanup());

describe("scheduling page for administrators", () => {
  it("renders class timetables with status, effective range and pagination", async () => {
    const user = userEvent.setup();
    schedulingApi.timetables.mockResolvedValue(pageOf([timetableRow], 21, 1, 2));
    renderScheduling();

    expect(screen.getByRole("heading", { name: "Scheduling" })).toBeTruthy();
    expect((await screen.findAllByText("Grade 1A")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("PUBLISHED").length).toBeGreaterThan(0);
    expect(screen.getByText(/2026-09-01 to open-ended/)).toBeTruthy();
    expect(screen.getByText(/Page 1 of 2/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(schedulingApi.timetables).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 20 }),
    ));
  });

  it("opens timetable detail with entries and read-only conflict diagnostics", async () => {
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    expect(await screen.findByText(/Monday · Period 1/)).toBeTruthy();
    expect(screen.getByText(/Mathematics · Tess Teacher/)).toBeTruthy();
    expect(screen.getByText(/08:00 – 09:00/)).toBeTruthy();
    expect(screen.getByText(/Teacher double-booked: Tuesday period 2/)).toBeTruthy();
    expect(schedulingApi.timetable).toHaveBeenCalledWith("tt-1");
    expect(schedulingApi.timetableConflicts).toHaveBeenCalledWith("tt-1");
  });

  it("shows loading, empty and retryable error states for timetables", async () => {
    schedulingApi.timetables.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderScheduling();
    expect(await screen.findByText("Loading timetables…")).toBeTruthy();
    unmount();

    schedulingApi.timetables.mockResolvedValue(pageOf([]));
    const emptyRender = renderScheduling();
    expect(await screen.findByText("No timetables found")).toBeTruthy();
    emptyRender.unmount();

    schedulingApi.timetables.mockRejectedValueOnce(new Error("Timetables unavailable"));
    schedulingApi.timetables.mockResolvedValue(pageOf([timetableRow]));
    const user = userEvent.setup();
    renderScheduling();
    expect(await screen.findByText("Timetables unavailable")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findAllByText("Grade 1A")).length).toBeGreaterThan(0);
  });
});

describe("examination sessions panel", () => {
  it("resolves examination and class labels with a safe paper-ID fallback", async () => {
    const user = userEvent.setup();
    renderScheduling("/scheduling?tab=sessions");

    await user.click(await screen.findByRole("tab", { name: "Examination sessions" }));
    expect((await screen.findAllByText("Midterm examinations")).length).toBeGreaterThan(0);
    expect(screen.getByText("Hall A")).toBeTruthy();
    expect(screen.getByText("paper-12…")).toBeTruthy();
    expect(screen.getAllByText("PUBLISHED").length).toBeGreaterThan(0);
    // Labels come from two bounded lookups, not per-row fetches.
    expect(examinationsApi.list).toHaveBeenCalledTimes(1);
    expect(examinationsApi.list).toHaveBeenCalledWith({ page: 1, limit: 100 });
  });

  it("shows the published snapshot roster honestly from roster_source", async () => {
    const user = userEvent.setup();
    renderScheduling("/scheduling?tab=sessions");

    await user.click(await screen.findByRole("button", { name: /view session starting/i }));
    expect(await screen.findByText(/Published roster snapshot \(1\)/)).toBeTruthy();
    expect(screen.getByText(/Amina Otieno/)).toBeTruthy();
    expect(screen.getByText("Tess Teacher")).toBeTruthy();
    expect(screen.getByText(/Ends \(server-computed\)/)).toBeTruthy();
  });

  it("shows the live examination roster when roster_source says so, without inferring from status", async () => {
    mockReads({ rosterSource: "EXAMINATION_ROSTER" });
    const user = userEvent.setup();
    renderScheduling("/scheduling?tab=sessions");

    await user.click(await screen.findByRole("button", { name: /view session starting/i }));
    expect(await screen.findByText(/Current examination roster \(not yet represented by a published snapshot\) \(1\)/)).toBeTruthy();
  });

  it("still renders sessions with ID fallbacks and a partial-resolution notice when label lookup fails", async () => {
    schedulingApi.classes.mockRejectedValue(new Error("Discovery unavailable"));
    const user = userEvent.setup();
    renderScheduling("/scheduling?tab=sessions");

    await user.click(await screen.findByRole("tab", { name: "Examination sessions" }));
    expect(await screen.findByText("Hall A")).toBeTruthy();
    expect(await screen.findByText(/name lookup is partial/i)).toBeTruthy();
    expect(screen.getAllByText(/class-1…|class-1/).length).toBeGreaterThan(0);
  });

  it("shows loading, empty and error states for sessions", async () => {
    const user = userEvent.setup();
    schedulingApi.sessions.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderScheduling("/scheduling?tab=sessions");
    await user.click(screen.getByRole("tab", { name: "Examination sessions" }));
    expect(await screen.findByText("Loading sessions…")).toBeTruthy();
    unmount();

    schedulingApi.sessions.mockResolvedValue(pageOf([]));
    const emptyRender = renderScheduling("/scheduling?tab=sessions");
    expect(await screen.findByText("No sessions found")).toBeTruthy();
    emptyRender.unmount();

    schedulingApi.sessions.mockRejectedValueOnce(new Error("Sessions unavailable"));
    renderScheduling("/scheduling?tab=sessions");
    expect(await screen.findByText("Sessions unavailable")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
});

describe("teacher access is read-only", () => {
  it("renders both tabs without any scheduling write controls", async () => {
    useAuth.mockReturnValue({
      user: teacherUser, role: "teacher", roles: ["teacher"],
      isAuthenticated: true, isLoading: false, logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderScheduling();

    expect((await screen.findAllByText("Grade 1A")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("tab", { name: "Examination sessions" }));
    expect(await screen.findByText("Hall A")).toBeTruthy();

    for (const pattern of [/create timetable|edit dates|add entry|edit|delete|remove|publish|reopen|add invigilator/i]) {
      expect(screen.queryByRole("button", { name: pattern })).toBeNull();
      expect(screen.queryByRole("link", { name: pattern })).toBeNull();
    }
    // Label lookups stay admin-gated: teachers never call the examinations list.
    expect(examinationsApi.list).not.toHaveBeenCalled();
  });
});

describe("teacher timetable detail is read-only", () => {
  it("shows entries and diagnostics without any mutation controls", async () => {
    useAuth.mockReturnValue({
      user: teacherUser, role: "teacher", roles: ["teacher"],
      isAuthenticated: true, isLoading: false, logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    expect(await screen.findByText(/Monday · Period 1/)).toBeTruthy();
    for (const pattern of [/create timetable|edit dates|add entry|publish|reopen|remove/i]) {
      expect(screen.queryByRole("button", { name: pattern })).toBeNull();
    }
    expect(schedulingApi.createTimetable).not.toHaveBeenCalled();
    expect(schedulingApi.saveTimetableEntry).not.toHaveBeenCalled();
    expect(schedulingApi.publishTimetable).not.toHaveBeenCalled();
    expect(schedulingApi.reopenTimetable).not.toHaveBeenCalled();
  });
});

describe("route protection", () => {
  it.each([
    ["learner", { user: learnerUser, role: "learner", roles: ["learner"], isAuthenticated: true, isLoading: false, logout: vi.fn() }],
    ["guardian", { user: guardianUser, role: "parent", roles: ["parent"], isAuthenticated: true, isLoading: false, logout: vi.fn() }],
  ])("redirects %s users away from /scheduling", async (_label, authValue) => {
    renderGuardedScheduling(authValue);
    expect(await screen.findByText("Unauthorized destination")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Scheduling" })).toBeNull();
  });

  it("allows teachers through the guard", async () => {
    renderGuardedScheduling({
      user: teacherUser, role: "TEACHER", roles: ["TEACHER"],
      isAuthenticated: true, isLoading: false, logout: vi.fn(),
    });
    expect(await screen.findByRole("heading", { name: "Scheduling" })).toBeTruthy();
  });

  it("redirects unauthenticated users to login", async () => {
    renderGuardedScheduling({
      user: null, role: null, roles: [], isAuthenticated: false, isLoading: false, logout: vi.fn(),
    });
    expect(await screen.findByText("Login destination")).toBeTruthy();
  });
});

describe("admin timetable management", () => {
  const dialogEl = () => document.querySelector("dialog");
  const entrySubmit = () => {
    const buttons = screen.getAllByRole("button", { name: "Add entry" });
    return buttons[buttons.length - 1];
  };
  const fillValidEntry = async (user) => {
    await user.selectOptions(screen.getByLabelText(/subject allocation/i), "alloc-1");
    await user.selectOptions(screen.getByLabelText(/^teacher/i), "teacher-9");
    fireEvent.change(screen.getByLabelText(/start time/i), { target: { value: "09:00" } });
    fireEvent.change(screen.getByLabelText(/end time/i), { target: { value: "10:00" } });
  };

  it("creates a timetable with the exact backend payload and refetches the list", async () => {
    const user = userEvent.setup();
    renderScheduling();
    await screen.findAllByText("Grade 1A");
    const listCallsBefore = schedulingApi.timetables.mock.calls.length;

    await user.click(screen.getByRole("button", { name: /create timetable/i }));
    await user.selectOptions(within(dialogEl()).getByLabelText(/class/i), "class-1");
    await user.selectOptions(await within(dialogEl()).findByLabelText(/term/i), "term-1");
    fireEvent.change(within(dialogEl()).getByLabelText(/effective from/i), { target: { value: "2026-09-01" } });

    await user.click(within(dialogEl()).getByRole("button", { name: "Create timetable" }));

    await waitFor(() => expect(schedulingApi.createTimetable).toHaveBeenCalledWith({
      class_id: "class-1",
      term_id: "term-1",
      effective_from: "2026-09-01",
      effective_to: null,
    }));
    await waitFor(() => expect(schedulingApi.timetables.mock.calls.length).toBeGreaterThan(listCallsBefore));
  });

  it("keeps published timetables read-only and offers reopen instead of edit controls", async () => {
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    expect(await screen.findByText(/Raider|published and read-only|This timetable is published and read-only/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /reopen timetable/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /add entry/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /edit dates/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^publish/i })).toBeNull();
  });

  it("shows editing, entry and publish controls for draft timetables", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    expect(await screen.findByRole("button", { name: /edit dates/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /add entry/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /publish timetable/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /edit monday period 1 entry/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /remove monday period 1 entry/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /reopen timetable/i })).toBeNull();
  });

  it("rejects an invalid entry time range client-side without calling the API", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /add entry/i }));
    await user.selectOptions(await screen.findByLabelText(/subject allocation/i), "alloc-1");
    await user.selectOptions(screen.getByLabelText(/^teacher/i), "teacher-9");
    fireEvent.change(screen.getByLabelText(/start time/i), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText(/end time/i), { target: { value: "09:00" } });
    await user.click(entrySubmit());

    expect(await screen.findByText(/end time must be after start time/i)).toBeTruthy();
    expect(schedulingApi.saveTimetableEntry).not.toHaveBeenCalled();
  });

  it("saves a valid entry with the exact upsert payload and scoped discovery", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /add entry/i }));
    await fillValidEntry(user);
    await user.click(entrySubmit());

    await waitFor(() => expect(schedulingApi.saveTimetableEntry).toHaveBeenCalledWith("tt-1", {
      class_subject_allocation_id: "alloc-1",
      teacher_id: "teacher-9",
      day_of_week: 1,
      period: 1,
      start_time: "09:00",
      end_time: "10:00",
      venue: null,
      notes: null,
    }));
    expect(teachingApi.offerings).toHaveBeenCalledWith(expect.objectContaining({
      class_id: "class-1", academic_year_id: "year-1",
    }));
  });

  it("displays backend overlap errors and keeps the entry form usable", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    schedulingApi.saveTimetableEntry.mockRejectedValue(new Error("Class timetable entries overlap in time"));
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /add entry/i }));
    await fillValidEntry(user);
    await user.click(entrySubmit());

    expect(await screen.findByText(/class timetable entries overlap in time/i)).toBeTruthy();
    expect(entrySubmit()).toBeTruthy();
  });

  it("prevents duplicate entry submission while saving is pending", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    schedulingApi.saveTimetableEntry.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /add entry/i }));
    await fillValidEntry(user);
    const submit = entrySubmit();
    await user.click(submit);
    await user.click(submit);
    expect(schedulingApi.saveTimetableEntry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /saving/i }).disabled).toBe(true);
  });

  it("publishes after confirmation, explains revalidation, and refetches detail", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /publish timetable/i }));
    expect(await screen.findByText(/publication revalidates every entry/i)).toBeTruthy();

    const detailCallsBefore = schedulingApi.timetable.mock.calls.length;
    const confirmButtons = screen.getAllByRole("button", { name: "Publish timetable" });
    await user.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => expect(schedulingApi.publishTimetable).toHaveBeenCalledWith("tt-1"));
    await waitFor(() => expect(schedulingApi.timetable.mock.calls.length).toBeGreaterThan(detailCallsBefore));
  });

  it("surfaces publication conflicts without losing the timetable context", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    schedulingApi.publishTimetable.mockRejectedValue(new Error("Teacher is already booked in another class at this time"));
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /publish timetable/i }));
    const confirmButtons = screen.getAllByRole("button", { name: "Publish timetable" });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    expect(await screen.findAllByText(/teacher is already booked/i)).toBeTruthy();
    expect(screen.getByText(/Monday · Period 1/)).toBeTruthy();
  });

  it("requires a reason to reopen and submits it exactly", async () => {
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /reopen timetable/i }));
    const submitReopen = () => {
      const buttons = screen.getAllByRole("button", { name: "Reopen timetable" });
      return user.click(buttons[buttons.length - 1]);
    };
    await submitReopen();
    expect(await screen.findByText(/a reason is required/i)).toBeTruthy();
    expect(schedulingApi.reopenTimetable).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/reason for reopening/i), "Room change");
    await submitReopen();
    await waitFor(() => expect(schedulingApi.reopenTimetable).toHaveBeenCalledWith("tt-1", { reason: "Room change" }));
  });

  it("removes an entry only after confirmation", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /remove monday period 1 entry/i }));
    expect(await screen.findByText(/will be removed from this timetable/i)).toBeTruthy();
    const removeButtons = screen.getAllByRole("button", { name: "Remove entry" });
    await user.click(removeButtons[removeButtons.length - 1]);
    await waitFor(() => expect(schedulingApi.deleteTimetableEntry).toHaveBeenCalledWith("tt-1", "entry-1"));
  });
});

describe("review corrections (Stage 2c M1/L1)", () => {
  it("paginates the teacher picker so teachers beyond the first page are selectable", async () => {
    schedulingApi.timetable.mockResolvedValue(draftTimetableDetail);
    teachingApi.teachers.mockImplementation(({ page }) => Promise.resolve(
      page === 1
        ? { data: [{ id: "teacher-9", first_name: "Grace", last_name: "Hopper" }], meta: { page: 1, limit: 100, total: 2, total_pages: 2 } }
        : { data: [{ id: "teacher-10", first_name: "Alan", last_name: "Turing" }], meta: { page: 2, limit: 100, total: 2, total_pages: 2 } },
    ));
    const user = userEvent.setup();
    renderScheduling();

    await user.click(await screen.findByRole("button", { name: /view timetable for grade 1a/i }));
    await user.click(await screen.findByRole("button", { name: /add entry/i }));
    await user.selectOptions(await screen.findByLabelText(/subject allocation/i), "alloc-1");
    await user.selectOptions(screen.getByLabelText(/^teacher/i), "teacher-10");
    fireEvent.change(screen.getByLabelText(/start time/i), { target: { value: "09:00" } });
    fireEvent.change(screen.getByLabelText(/end time/i), { target: { value: "10:00" } });

    const buttons = screen.getAllByRole("button", { name: "Add entry" });
    await user.click(buttons[buttons.length - 1]);

    await waitFor(() => expect(schedulingApi.saveTimetableEntry).toHaveBeenCalledWith(
      "tt-1",
      expect.objectContaining({ teacher_id: "teacher-10" }),
    ));
    expect(teachingApi.teachers).toHaveBeenCalledWith({ page: 2, limit: 100 });
  });

  it("requires an end date when a created timetable is not open-ended", async () => {
    const user = userEvent.setup();
    renderScheduling();
    await screen.findAllByText("Grade 1A");

    await user.click(screen.getByRole("button", { name: /create timetable/i }));
    const dialog = document.querySelector("dialog");
    await user.selectOptions(within(dialog).getByLabelText(/class/i), "class-1");
    await user.selectOptions(await within(dialog).findByLabelText(/term/i), "term-1");
    fireEvent.change(within(dialog).getByLabelText(/effective from/i), { target: { value: "2026-09-01" } });
    await user.click(within(dialog).getByLabelText(/open-ended/i));
    await user.click(within(dialog).getByRole("button", { name: "Create timetable" }));

    expect(await screen.findByText(/effective to is required unless/i)).toBeTruthy();
    expect(schedulingApi.createTimetable).not.toHaveBeenCalled();
  });
});

describe("URL synchronization", () => {
  function NavigationHarness() {
    const navigate = useNavigate();
    return (
      <>
        <button type="button" onClick={() => navigate("/scheduling?tab=sessions&paper_id=paper-9")}>Go to sessions for paper</button>
        <button type="button" onClick={() => navigate(-1)}>Back</button>
        <Routes>
          <Route path="/scheduling" element={<SchedulingPage />} />
        </Routes>
      </>
    );
  }

  it("honours deep-link tab/paper filters and restores them on back navigation", async () => {
    renderScheduling("/scheduling?tab=sessions&paper_id=paper-9");
    expect(await screen.findByText("Hall A")).toBeTruthy();
    expect(schedulingApi.sessions).toHaveBeenCalledWith(expect.objectContaining({ paper_id: "paper-9" }));
  });

  it("updates tab and filters from the URL while mounted, and back restores the timetables tab", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/scheduling"]}>
          <NavigationHarness />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect((await screen.findAllByText("Grade 1A")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Go to sessions for paper" }));
    expect(await screen.findByText("Hall A")).toBeTruthy();
    expect(schedulingApi.sessions).toHaveBeenCalledWith(expect.objectContaining({ paper_id: "paper-9" }));

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect((await screen.findByRole("tab", { name: "Class timetables" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Hall A")).toBeNull();
  });
});

describe("sidebar navigation", () => {
  const renderSidebarFor = (authValue) => {
    useAuth.mockReturnValue(authValue);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Sidebar open={false} onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it("shows Scheduling to admins and teachers only", async () => {
    const { unmount } = renderSidebarFor({
      user: adminUser, role: "admin", roles: ["admin"], logout: vi.fn(),
    });
    expect((await screen.findByRole("link", { name: /scheduling/i })).getAttribute("href")).toBe("/scheduling");
    unmount();

    renderSidebarFor({
      user: teacherUser, role: "teacher", roles: ["teacher"], logout: vi.fn(),
    });
    expect(await screen.findByRole("link", { name: /scheduling/i })).toBeTruthy();
    cleanup();

    renderSidebarFor({
      user: learnerUser, role: "learner", roles: ["learner"], logout: vi.fn(),
    });
    await screen.findByRole("link", { name: /my results/i });
    expect(screen.queryByRole("link", { name: /scheduling/i })).toBeNull();
    cleanup();

    renderSidebarFor({
      user: guardianUser, role: "parent", roles: ["parent"], logout: vi.fn(),
    });
    await screen.findByRole("link", { name: /linked learner results/i });
    expect(screen.queryByRole("link", { name: /scheduling/i })).toBeNull();
  });

  it("shows exactly one Scheduling item for SCHOOL_ADMIN + TEACHER accounts", async () => {
    renderSidebarFor({
      user: adminUser, role: "TEACHER", roles: ["TEACHER", "SCHOOL_ADMIN"], logout: vi.fn(),
    });
    expect(await screen.findAllByRole("link", { name: /scheduling/i })).toHaveLength(1);
    // Admin destinations remain available alongside the teacher union.
    expect(screen.getByRole("link", { name: /examinations/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /my assessments/i })).toBeTruthy();
  });

  it("keeps Scheduling accessible for TEACHER + GUARDIAN accounts via the teacher role", async () => {
    renderSidebarFor({
      user: teacherUser, role: "TEACHER", roles: ["TEACHER", "parent"], logout: vi.fn(),
    });
    expect(await screen.findByRole("link", { name: /scheduling/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /linked learner results/i })).toBeTruthy();
  });
});
