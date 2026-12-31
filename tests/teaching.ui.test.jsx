import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TeachingManagement from "../src/features/teaching/TeachingManagement.jsx";
import { teachingApi } from "../src/api/teaching.api.js";
import { academicApi } from "../src/api/academic.api.js";

vi.mock("../src/api/teaching.api.js", () => ({
  teachingApi: {
    teachers: vi.fn(), teacher: vi.fn(), createTeacher: vi.fn(), updateTeacher: vi.fn(),
    deactivateTeacher: vi.fn(), teacherAssignments: vi.fn(), subjects: vi.fn(),
    subject: vi.fn(), createSubject: vi.fn(), updateSubject: vi.fn(),
    deactivateSubject: vi.fn(), offerings: vi.fn(), offering: vi.fn(),
    createOffering: vi.fn(), updateOffering: vi.fn(), deactivateOffering: vi.fn(),
    offeringAssignments: vi.fn(), createAssignment: vi.fn(), endAssignment: vi.fn(),
    replaceAssignment: vi.fn(),
  },
}));
vi.mock("../src/api/academic.api.js", () => ({
  academicApi: { years: vi.fn(), classes: vi.fn() },
}));

const yearId = "c9d46a09-1624-4ba2-832e-9058181458b3";
const classId = "11111111-1624-4ba2-832e-9058181458b3";
const subjectId = "22222222-1624-4ba2-832e-9058181458b3";
const teacherId = "33333333-1624-4ba2-832e-9058181458b3";
const offeringId = "44444444-1624-4ba2-832e-9058181458b3";
const assignmentId = "55555555-1624-4ba2-832e-9058181458b3";
const page = (data, total = data.length) => ({
  data,
  meta: { page: 1, limit: 20, total, total_pages: Math.ceil(total / 20) },
});
const teacher = {
  id: teacherId, first_name: "Ada", last_name: "Lovelace", employee_number: "EMP-1",
  email: "ada@example.test", user_account_id: null, is_active: true,
};
const subject = { id: subjectId, code: "MATH", name: "Mathematics", is_active: true };
const year = { id: yearId, code: "2026", name: "School year", status: "ACTIVE" };
const klass = { id: classId, name: "Grade 1 A", grade_name: "Grade 1", academic_year_code: "2026" };
const offering = {
  id: offeringId, academic_year_id: yearId, academic_year_code: "2026",
  class_id: classId, class_name: klass.name, subject_id: subjectId,
  subject_code: subject.code, subject_name: subject.name, is_active: true,
  subject_is_active: true,
};
const assignment = {
  id: assignmentId, class_subject_allocation_id: offeringId, teacher_id: teacherId,
  teacher_name: "Ada Lovelace", employee_number: "EMP-1",
  starts_on: "2026-01-01", ends_on: null, assignment_reason: "Approved",
};

function mount(node) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  teachingApi.teachers.mockResolvedValue(page([teacher]));
  teachingApi.teacher.mockResolvedValue({ data: teacher });
  teachingApi.createTeacher.mockResolvedValue({ data: teacher });
  teachingApi.updateTeacher.mockResolvedValue({ data: teacher });
  teachingApi.teacherAssignments.mockResolvedValue(page([]));
  teachingApi.subjects.mockResolvedValue(page([subject]));
  teachingApi.subject.mockResolvedValue({ data: subject });
  teachingApi.createSubject.mockResolvedValue({ data: subject });
  teachingApi.updateSubject.mockResolvedValue({ data: subject });
  teachingApi.offerings.mockResolvedValue(page([offering]));
  teachingApi.offering.mockResolvedValue({ data: offering });
  teachingApi.createOffering.mockResolvedValue({ data: offering });
  teachingApi.offeringAssignments.mockResolvedValue(page([assignment]));
  teachingApi.createAssignment.mockResolvedValue({ data: assignment });
  teachingApi.replaceAssignment.mockResolvedValue({ data: assignment });
  teachingApi.endAssignment.mockResolvedValue({ data: { ...assignment, ends_on: "2026-06-30" } });
  academicApi.years.mockResolvedValue(page([year]));
  academicApi.classes.mockResolvedValue(page([klass]));
});
afterEach(cleanup);

describe("teaching administration", () => {
  it("searches teacher profiles, displays account state separately, and creates a profile", async () => {
    const user = userEvent.setup();
    mount(<TeachingManagement />);
    await screen.findAllByText("Ada Lovelace");
    expect(await screen.findAllByText("Not linked")).not.toHaveLength(0);
    await user.type(screen.getByRole("textbox", { name: "Search teachers" }), "Ada");
    await waitFor(() => expect(teachingApi.teachers).toHaveBeenLastCalledWith(expect.objectContaining({ search: "Ada" })));
    await user.click(screen.getByRole("button", { name: "Add teacher" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("First name"), "Grace");
    await user.type(within(dialog).getByLabelText("Last name"), "Hopper");
    await user.type(within(dialog).getByLabelText("WhatsApp number (optional)"), "0712 345 678");
    await user.click(within(dialog).getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(teachingApi.createTeacher).toHaveBeenCalledWith(expect.objectContaining({
      first_name: "Grace", last_name: "Hopper", employee_number: null, email: null, whatsapp_number: "+254712345678", user_account_id: null,
    })));
  });

  it("uses the backend pagination metadata for teacher directory navigation", async () => {
    const user = userEvent.setup();
    teachingApi.teachers.mockResolvedValue(page([teacher], 41));
    mount(<TeachingManagement />);
    await screen.findAllByText("Ada Lovelace");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(teachingApi.teachers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 20 })));
  });

  it("shows backend errors when teacher creation fails", async () => {
    const user = userEvent.setup();
    teachingApi.createTeacher.mockRejectedValueOnce({ message: "Duplicate employee number" });
    mount(<TeachingManagement />);
    await user.click(await screen.findByRole("button", { name: "Add teacher" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("First name"), "Grace");
    await user.type(within(dialog).getByLabelText("Last name"), "Hopper");
    await user.click(within(dialog).getByRole("button", { name: "Save profile" }));
    expect(await within(dialog).findByText("Duplicate employee number")).toBeTruthy();
  });

  it("shows account linkage separately and confirms profile deactivation", async () => {
    const user = userEvent.setup();
    teachingApi.teacher.mockResolvedValueOnce({ data: { ...teacher, user_account_id: yearId } });
    mount(<TeachingManagement />);
    await screen.findAllByText("Ada Lovelace");
    await user.click((await screen.findAllByRole("button", { name: "View" }))[0]);
    const detail = screen.getByRole("dialog");
    expect(await within(detail).findByText(`Linked · ${yearId.slice(0, 8)}`)).toBeTruthy();
    expect(within(detail).getByText("Not exposed by this API")).toBeTruthy();
    expect(teachingApi.teacherAssignments).toHaveBeenCalledWith(teacherId, { page: 1, limit: 20 });
    await user.click(within(detail).getByRole("button", { name: "Close" }));
    await user.click((await screen.findAllByRole("button", { name: "Deactivate" }))[0]);
    const confirmation = screen.getByRole("dialog");
    expect(within(confirmation).getByText(/does not deactivate a linked login account/)).toBeTruthy();
    await user.click(within(confirmation).getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(teachingApi.deactivateTeacher).toHaveBeenCalledWith(teacherId));
  });

  it("resolves a teacher assignment's offering names on demand", async () => {
    const user = userEvent.setup();
    teachingApi.teacherAssignments.mockResolvedValueOnce(page([assignment]));
    mount(<TeachingManagement />);
    await screen.findAllByText("Ada Lovelace");
    await user.click((await screen.findAllByRole("button", { name: "View" }))[0]);
    const detail = screen.getByRole("dialog");
    await within(detail).findAllByText("Current");
    await user.click((await within(detail).findAllByRole("button", { name: "View offering" }))[0]);
    await waitFor(() => expect(teachingApi.offering).toHaveBeenCalledWith(offeringId));
    expect(await screen.findAllByText(/Grade 1 A/)).not.toHaveLength(0);
    expect(await screen.findAllByText(/Mathematics/)).not.toHaveLength(0);
  });

  it("updates a teacher profile and supports backend-supported reactivation", async () => {
    const user = userEvent.setup();
    teachingApi.teachers.mockResolvedValue(page([{ ...teacher, is_active: false }]));
    mount(<TeachingManagement />);
    await screen.findAllByText("Ada Lovelace");
    await user.click((await screen.findAllByRole("button", { name: "Edit" }))[0]);
    const dialog = screen.getByRole("dialog");
    await user.clear(within(dialog).getByLabelText("First name"));
    await user.type(within(dialog).getByLabelText("First name"), "Augusta");
    await user.click(within(dialog).getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(teachingApi.updateTeacher).toHaveBeenCalledWith(teacherId, expect.objectContaining({ first_name: "Augusta" })));
    await user.click((await screen.findAllByRole("button", { name: "Activate" }))[0]);
    await waitFor(() => expect(teachingApi.updateTeacher).toHaveBeenCalledWith(teacherId, { is_active: true }));
  });

  it("creates subjects with backend-normalized validation and displays subject detail", async () => {
    const user = userEvent.setup();
    teachingApi.createSubject.mockRejectedValueOnce({ message: "Subject code already exists" });
    mount(<TeachingManagement initialSection="subjects" />);
    await screen.findAllByText("MATH");
    await user.click(screen.getByRole("button", { name: "Add subject" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Subject code"), "sci");
    await user.type(within(dialog).getByLabelText("Subject name"), "Science");
    await user.click(within(dialog).getByRole("button", { name: "Save subject" }));
    expect(await within(dialog).findByText("Subject code already exists")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Save subject" }));
    await waitFor(() => expect(teachingApi.createSubject).toHaveBeenLastCalledWith({ code: "SCI", name: "Science" }));
    await user.click((await screen.findAllByRole("button", { name: "View" }))[0]);
    expect(await screen.findByText("Created")).toBeTruthy();
    expect(teachingApi.subject).toHaveBeenCalledWith(subjectId);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await user.click((await screen.findAllByRole("button", { name: "Edit" }))[0]);
    const edit = screen.getByRole("dialog");
    await user.clear(within(edit).getByLabelText("Subject name"));
    await user.type(within(edit).getByLabelText("Subject name"), "Natural Science");
    await user.click(within(edit).getByRole("button", { name: "Save subject" }));
    await waitFor(() => expect(teachingApi.updateSubject).toHaveBeenCalledWith(subjectId, expect.objectContaining({ name: "Natural Science" })));
  });

  it("requires a year-scoped class and creates a canonical offering", async () => {
    const user = userEvent.setup();
    mount(<TeachingManagement initialSection="offerings" />);
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getByRole("button", { name: "Create offering" }));
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText("Select academic year"), yearId);
    await user.selectOptions(await within(dialog).findByLabelText("Select class"), classId);
    await user.selectOptions(await within(dialog).findByLabelText("Select subject"), subjectId);
    await user.click(within(dialog).getByRole("button", { name: "Create offering" }));
    await waitFor(() => expect(teachingApi.createOffering).toHaveBeenCalledWith({
      academic_year_id: yearId, class_id: classId, subject_id: subjectId,
    }));
    expect(academicApi.classes).toHaveBeenCalledWith(expect.objectContaining({ academic_year_id: yearId, is_active: "true" }));
  });

  it("confirms offering deactivation rather than changing status immediately", async () => {
    const user = userEvent.setup();
    mount(<TeachingManagement initialSection="offerings" />);
    await user.click((await screen.findAllByRole("button", { name: "Deactivate" }))[0]);
    const dialog = screen.getByRole("dialog");
    expect(teachingApi.deactivateOffering).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(teachingApi.deactivateOffering).toHaveBeenCalledWith(offeringId));
  });

  it("reactivates an offering with the backend-supported status update", async () => {
    const user = userEvent.setup();
    teachingApi.offerings.mockResolvedValue(page([{ ...offering, is_active: false }]));
    mount(<TeachingManagement initialSection="offerings" />);
    await user.click((await screen.findAllByRole("button", { name: "Activate" }))[0]);
    await waitFor(() => expect(teachingApi.updateOffering).toHaveBeenCalledWith(offeringId, { is_active: true }));
  });

  it("creates and atomically replaces an offering assignment", async () => {
    const user = userEvent.setup();
    teachingApi.createAssignment.mockRejectedValueOnce({ message: "Overlapping assignment dates" });
    mount(<TeachingManagement initialSection="offerings" />);
    await user.click((await screen.findAllByRole("button", { name: "Assignments" }))[0]);
    const detail = screen.getByRole("dialog");
    await within(detail).findAllByText("Ada Lovelace");
    await user.click(within(detail).getByRole("button", { name: "Assign teacher" }));
    const assignmentForm = screen.getAllByRole("dialog").at(-1);
    await user.selectOptions(await within(assignmentForm).findByLabelText("Select teacher profile"), teacherId);
    await user.type(within(assignmentForm).getByLabelText("Effective start date"), "2026-01-01");
    await user.type(within(assignmentForm).getByLabelText("Reason"), "Approved assignment");
    await user.click(within(assignmentForm).getByRole("button", { name: "Confirm assignment" }));
    expect(await within(assignmentForm).findByText("Overlapping assignment dates")).toBeTruthy();
    await user.click(within(assignmentForm).getByRole("button", { name: "Confirm assignment" }));
    await waitFor(() => expect(teachingApi.createAssignment).toHaveBeenCalledWith(offeringId, {
      teacher_id: teacherId, starts_on: "2026-01-01", reason: "Approved assignment",
    }));
    await user.click((await within(detail).findAllByRole("button", { name: "Replace" }))[0]);
    const replaceForm = screen.getAllByRole("dialog").at(-1);
    await user.selectOptions(await within(replaceForm).findByLabelText("Select replacement teacher profile"), teacherId);
    await user.type(within(replaceForm).getByLabelText("Replacement effective date"), "2026-02-01");
    await user.type(within(replaceForm).getByLabelText("Reason"), "Staffing change");
    await user.click(within(replaceForm).getByRole("button", { name: "Confirm replacement" }));
    await waitFor(() => expect(teachingApi.replaceAssignment).toHaveBeenCalledWith(offeringId, assignmentId, {
      teacher_id: teacherId, effective_on: "2026-02-01", reason: "Staffing change",
    }));
  });

  it("ends an assignment through the backend history action", async () => {
    const user = userEvent.setup();
    mount(<TeachingManagement initialSection="offerings" />);
    await user.click((await screen.findAllByRole("button", { name: "Assignments" }))[0]);
    const detail = screen.getByRole("dialog");
    await within(detail).findAllByText("Ada Lovelace");
    await user.click((await within(detail).findAllByRole("button", { name: "End" }))[0]);
    const endForm = screen.getAllByRole("dialog").at(-1);
    await user.type(within(endForm).getByLabelText("Assignment end date"), "2026-06-30");
    await user.type(within(endForm).getByLabelText("Reason"), "End of appointment");
    await user.click(within(endForm).getByRole("button", { name: "Confirm end" }));
    await waitFor(() => expect(teachingApi.endAssignment).toHaveBeenCalledWith(offeringId, assignmentId, {
      ends_on: "2026-06-30", reason: "End of appointment",
    }));
  });
});

it("retains teacher invitation selections across directory layouts", async () => {
  const user = userEvent.setup();
  mount(<TeachingManagement />);
  const label = "Select Ada Lovelace for invitation";
  await user.click(await screen.findByLabelText(label));
  await user.click(screen.getByRole("button", {name:"List"}));
  expect(screen.getByRole("button", {name:"List"}).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getAllByLabelText(label).every(input => input.checked)).toBe(true);
  await user.click(screen.getByRole("button", {name:"Cards"}));
  screen.getByText("Prepare WhatsApp links (1)");
  await user.click(screen.getByText("Clear selection"));
  expect(screen.getByLabelText(label).checked).toBe(false);
});
