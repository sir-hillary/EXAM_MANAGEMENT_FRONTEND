import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import Attendance from "../src/features/attendance/Attendance.jsx";
import { attendanceApi, classesApi, learnerPortalApi } from "../src/api";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api", () => ({
  cleanAttendanceParams: (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "" && value !== undefined && value !== null)),
  attendanceApi: {
    listClasses: vi.fn(),
    listClassLearners: vi.fn(),
    listRegisters: vi.fn(),
    getRegister: vi.fn(),
    createRegister: vi.fn(),
    updateRecords: vi.fn(),
    submitRegister: vi.fn(),
    reopenRegister: vi.fn(),
    myRecords: vi.fn(),
    learnerRecords: vi.fn(),
  },
  classesApi: { getAll: vi.fn() },
  learnerPortalApi: { guardianLearners: vi.fn() },
}));

const registerId = "11111111-1111-4111-8111-111111111111";
const learnerId = "22222222-2222-4222-8222-222222222222";
const register = {
  id: registerId,
  class_id: "33333333-3333-4333-8333-333333333333",
  class_name: "Grade 5 A",
  attendance_date: "2026-12-15",
  status: "SUBMITTED",
  records: [{ learner_id: learnerId, learner_name: "Ada Lovelace", status: "PRESENT" }],
};

const page = (data) => ({ data, meta: { page: 1, limit: 20, total: data.length, total_pages: 1 } });

function renderAttendance() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Attendance />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  classesApi.getAll.mockResolvedValue({ data: [{ id: register.class_id, name: "Grade 5 A" }] });
  attendanceApi.listRegisters.mockResolvedValue(page([register]));
  attendanceApi.getRegister.mockResolvedValue({ data: register });
  attendanceApi.listClasses.mockResolvedValue({ data: [{ id: register.class_id, name: "Grade 5 A" }], meta: { page: 1, limit: 100, total: 1, total_pages: 1 } });
  attendanceApi.listClassLearners.mockResolvedValue({ data: [{ learner_id: learnerId, learner_name: "Ada Lovelace" }], meta: { page: 1, limit: 100, total: 1, total_pages: 1 } });
  attendanceApi.myRecords.mockResolvedValue(page([]));
  attendanceApi.learnerRecords.mockResolvedValue(page([]));
  learnerPortalApi.guardianLearners.mockResolvedValue(page([{
    id: learnerId,
    first_name: "Ada",
    last_name: "Lovelace",
    admission_number: "A-001",
  }]));
});

afterEach(cleanup);

describe("teacher and administrator attendance workflow", () => {
  it("locks submitted registers against ordinary editing", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"] });
    renderAttendance();

    await user.click(await screen.findByRole("button", { name: "Open", exact: true }));
    const status = await screen.findByRole("combobox", { name: /status for ada lovelace/i });
    expect(status.disabled).toBe(true);
    expect(screen.getByText("Submitted registers are locked.")).toBeTruthy();
    expect(screen.getByText("1 of 1 marked")).toBeTruthy();
    await user.type(screen.getByLabelText("Find a learner"), "xyz");
    expect(status.closest("tr").hidden).toBe(true);
    await user.click(screen.getByText("Show everyone"));
    expect(status.closest("tr").hidden).toBe(false);
    expect(status.disabled).toBe(true);
    expect(attendanceApi.getRegister).toHaveBeenCalledWith(registerId);
  });
});

describe("guardian attendance workflow", () => {
  it("selects only verified linked learners before requesting attendance", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ role: "guardian", roles: ["guardian"] });
    renderAttendance();

    const learnerSelect = await screen.findByRole("combobox", { name: "Linked learner" });
    await waitFor(() => expect(learnerPortalApi.guardianLearners).toHaveBeenCalled());
    expect(screen.getByRole("option", { name: /Ada Lovelace/ })).toBeTruthy();
    await user.selectOptions(learnerSelect, learnerId);
    expect(attendanceApi.learnerRecords).toHaveBeenCalledWith(learnerId, {
      page: 1, limit: 20,
    });
  });
});

it("does not send empty date filters for learner attendance", async () => {
  useAuth.mockReturnValue({ role: "learner", roles: ["learner"] });
  renderAttendance();
  await waitFor(() => expect(attendanceApi.myRecords).toHaveBeenCalledWith({ page: 1, limit: 20 }));
});

it("saves pending edits before submitting a draft register", async () => {
  const user = userEvent.setup();
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"] });
  const draft = { ...register, status: "DRAFT", records: [{ learner_id: learnerId, learner_name: "Ada Lovelace", status: "PRESENT" }] };
  attendanceApi.listRegisters.mockResolvedValue(page([draft]));
  attendanceApi.getRegister.mockResolvedValue({ data: draft });
  attendanceApi.updateRecords.mockResolvedValue({ data: { ...draft, records: [{ ...draft.records[0], status: "ABSENT", reason: "Illness" }] } });
  attendanceApi.submitRegister.mockResolvedValue({ data: { ...draft, status: "SUBMITTED" } });
  renderAttendance();

  await user.click(await screen.findByRole("button", { name: "Open", exact: true }));
  await user.selectOptions(await screen.findByRole("combobox", { name: /status for ada lovelace/i }), "ABSENT");
  await user.type(screen.getByRole("textbox", { name: /reason for ada lovelace/i }), "Illness");
  await user.click(screen.getByRole("button", { name: /submit register/i }));
  const confirmDialog = await screen.findByRole("dialog", { name: /submit register/i });
  await user.click(within(confirmDialog).getByRole("button", { name: "Submit register" }));

  await waitFor(() => expect(attendanceApi.updateRecords).toHaveBeenCalledWith(registerId, {
    records: [{ learner_id: learnerId, status: "ABSENT", reason: "Illness" }],
  }));
  expect(attendanceApi.submitRegister).toHaveBeenCalledWith(registerId);
  expect(attendanceApi.submitRegister.mock.invocationCallOrder[0]).toBeGreaterThan(attendanceApi.updateRecords.mock.invocationCallOrder[0]);
});

it("loads all roster pages for the exact register day even with no saved marks", async () => {
  const user = userEvent.setup();
  useAuth.mockReturnValue({ role: "admin", roles: ["admin"] });
  const draft = { ...register, status: "DRAFT", records: [] };
  attendanceApi.getRegister.mockResolvedValue({ data: draft });
  attendanceApi.listClassLearners.mockImplementation(async (_, params) => ({
    data: [{ learner_id: "row" + params.page, display_name: "Learner " + params.page }],
    meta: { page: params.page, total_pages: 2 },
  }));
  renderAttendance();
  await user.click(await screen.findByRole("button", {name:"Open"}));
  expect(await screen.findByLabelText("Status for Learner 2")).toBeTruthy();
  expect(screen.getByLabelText("Status for Learner 1")).toBeTruthy();
  expect(attendanceApi.listClassLearners).toHaveBeenNthCalledWith(2, draft.class_id,
    { attendance_date: "2026-12-15", page: 2, limit: 100 });
});

it("can select a verified learner beyond the first page", async () => {
  useAuth.mockReturnValue({ role: "parent", roles: ["parent"] });
  learnerPortalApi.guardianLearners.mockImplementation(async ({page}) => ({
    data: [{id: "id"+page, display_name: "Child "+page}], meta:{total_pages:2},
  }));
  const user = userEvent.setup();
  renderAttendance();
  await screen.findByRole("option", {name:"Child 2"});
  await user.selectOptions(screen.getByLabelText("Linked learner"), "id2");
  await waitFor(()=>expect(attendanceApi.learnerRecords).toHaveBeenCalledWith("id2",{page:1,limit:20}));
});
