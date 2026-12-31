import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ExaminationManagement from "../src/features/examinations/ExaminationManagement.jsx";
import ExaminationDetail from "../src/features/examinations/ExaminationDetail.jsx";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import { academicApi } from "../src/api/academic.api.js";
import { teachingApi } from "../src/api/teaching.api.js";
import { examinationsApi } from "../src/api/examinations.api.js";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/academic.api.js", () => ({
  academicApi: {
    years: vi.fn(), year: vi.fn(), terms: vi.fn(), term: vi.fn(),
    classes: vi.fn(), class: vi.fn(), learners: vi.fn(), placements: vi.fn(),
  },
}));
vi.mock("../src/api/teaching.api.js", () => ({
  teachingApi: { offerings: vi.fn(), offering: vi.fn() },
}));
vi.mock("../src/api/examinations.api.js", () => ({
  examinationsApi: {
    setClearance: vi.fn(), list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), activate: vi.fn(), close: vi.fn(),
    classes: vi.fn(), addClass: vi.fn(), removeClass: vi.fn(),
    subjects: vi.fn(), addSubject: vi.fn(), papers: vi.fn(), createPaper: vi.fn(), updatePaper: vi.fn(),
    weights: vi.fn(), weightScheme: vi.fn(), createWeightScheme: vi.fn(),
    rosters: vi.fn(), initializeRoster: vi.fn(), correctRoster: vi.fn(),
  },
}));

const yearId = "c9d46a09-1624-4ba2-832e-9058181458b3";
const termId = "11111111-1624-4ba2-832e-9058181458b3";
const classId = "22222222-1624-4ba2-832e-9058181458b3";
const otherClassId = "33333333-1624-4ba2-832e-9058181458b3";
const outsideDivisionId = "14141414-1624-4ba2-832e-9058181458b3";
const subjectId = "44444444-1624-4ba2-832e-9058181458b3";
const otherSubjectId = "55555555-1624-4ba2-832e-9058181458b3";
const allocationId = "66666666-1624-4ba2-832e-9058181458b3";
const examId = "77777777-1624-4ba2-832e-9058181458b3";
const rosterId = "88888888-1624-4ba2-832e-9058181458b3";
const learnerId = "99999999-1624-4ba2-832e-9058181458b3";
const secondLearnerId = "aaaaaaaa-1624-4ba2-832e-9058181458b3";
const placementId = "bbbbbbbb-1624-4ba2-832e-9058181458b3";
const secondPlacementId = "cccccccc-1624-4ba2-832e-9058181458b3";
const page = (data, total = data.length) => ({
  data,
  meta: { page: 1, limit: 20, total, total_pages: Math.ceil(total / 20) },
});
const year = { id: yearId, code: "2026", name: "School year", status: "ACTIVE", starts_on: "2026-01-01", ends_on: "2026-12-31" };
const term = { id: termId, academic_year_id: yearId, name: "Term 1", starts_on: "2026-01-01", ends_on: "2026-04-30", status: "ACTIVE" };
const examination = { id: examId, term_id: termId, academic_year_id: yearId, title: "Mid-year examination", starts_on: "2026-03-01", ends_on: "2026-03-10", status: "DRAFT" };
const participation = { id: "dddddddd-1624-4ba2-832e-9058181458b3", examination_id: examId, class_id: classId, class_name: "Grade 1 A", term_id: termId, academic_year_id: yearId };
const klass = { id: classId, academic_year_id: yearId, grade_level_id: "eeeeeeee-1624-4ba2-832e-9058181458b3", division_id: "ffffffff-1624-4ba2-832e-9058181458b3", division_code: "PRI", grade_name: "Grade 1", grade_code: "G1", name: "Grade 1 A", academic_year_code: "2026", is_active: true };
const otherClass = { ...klass, id: otherClassId, name: "Grade 1 B" };
const outsideDivisionClass = { ...klass, id: outsideDivisionId, division_id: "15151515-1624-4ba2-832e-9058181458b3", division_code: "SEC", grade_name: "Grade 2", name: "Grade 2 B" };
const subject = { id: subjectId, examination_id: examId, class_id: classId, class_subject_allocation_id: allocationId, subject_id: "12121212-1624-4ba2-832e-9058181458b3", subject_code: "MATH", subject_name: "Mathematics" };
const offering = { id: allocationId, class_id: classId, academic_year_id: yearId, subject_id: subject.subject_id, class_name: klass.name, subject_code: "MATH", subject_name: "Mathematics", is_active: true, subject_is_active: true };
const paper = { id: "16161616-1624-4ba2-832e-9058181458b3", examination_subject_id: subjectId, paper_code: "P1", title: "Written paper", maximum_marks: "100", display_order: 1 };
const roster = { id: rosterId, learner_id: learnerId, placement_id: placementId, admission_number: "A-001", first_name: "Ada", last_name: "Lovelace", correction_reason: null };
const learner = { id: learnerId, admission_number: "A-001", first_name: "Ada", last_name: "Lovelace" };
const secondLearner = { id: secondLearnerId, admission_number: "A-002", first_name: "Grace", last_name: "Hopper" };
const placement = { id: placementId, learner_id: learnerId, class_id: classId, academic_year_id: yearId, starts_on: "2026-01-01", ends_on: null, placement_reason: "Admission" };
const secondPlacement = { id: secondPlacementId, learner_id: secondLearnerId, class_id: classId, academic_year_id: yearId, starts_on: "2026-01-01", ends_on: null, placement_reason: "Admission" };

function mount(path = "/examinations") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/examinations" element={<ExaminationManagement />} />
        <Route path="/examinations/division/:id" element={<p>Division plan destination</p>} />
        <Route path="/examinations/:examinationId" element={<ExaminationDetail />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  examinationsApi.list.mockResolvedValue(page([examination]));
  examinationsApi.get.mockResolvedValue({ data: examination });
  examinationsApi.create.mockResolvedValue({ data: examination });
  examinationsApi.update.mockResolvedValue({ data: examination });
  examinationsApi.activate.mockResolvedValue({ data: { ...examination, status: "ACTIVE" } });
  examinationsApi.close.mockResolvedValue({ data: { ...examination, status: "CLOSED" } });
  examinationsApi.classes.mockResolvedValue(page([participation]));
  examinationsApi.addClass.mockResolvedValue({ data: participation });
  examinationsApi.removeClass.mockResolvedValue(undefined);
  examinationsApi.subjects.mockResolvedValue(page([subject]));
  examinationsApi.addSubject.mockResolvedValue({ data: subject });
  examinationsApi.papers.mockResolvedValue(page([]));
  examinationsApi.createPaper.mockResolvedValue({ data: { id: "paper-id" } });
  examinationsApi.updatePaper.mockResolvedValue({ data: { id: "paper-id" } });
  examinationsApi.weights.mockResolvedValue(page([]));
  examinationsApi.createWeightScheme.mockResolvedValue({ data: { id: "scheme-id" } });
  examinationsApi.rosters.mockResolvedValue(page([roster]));
  examinationsApi.initializeRoster.mockResolvedValue({ data: [roster] });
  examinationsApi.correctRoster.mockResolvedValue({ data: { ...roster, correction_reason: "Verified record" } });
  academicApi.years.mockResolvedValue(page([year]));
  academicApi.year.mockResolvedValue({ data: year });
  academicApi.terms.mockResolvedValue(page([term]));
  academicApi.term.mockResolvedValue({ data: term });
  academicApi.classes.mockResolvedValue(page([klass, otherClass, outsideDivisionClass]));
  academicApi.class.mockImplementation(async (id) => ({ data: id === otherClassId ? otherClass : klass }));
  academicApi.learners.mockResolvedValue(page([learner, secondLearner]));
  academicApi.placements.mockImplementation(async (id) => page([id === secondLearnerId ? secondPlacement : placement]));
  teachingApi.offerings.mockResolvedValue(page([offering]));
  teachingApi.offering.mockResolvedValue({ data: offering });
});
afterEach(cleanup);

describe("examination management", () => {
  it("searches, filters and paginates the canonical examination directory", async () => {
    const user = userEvent.setup();
    examinationsApi.list.mockResolvedValue(page([examination], 41));
    mount();
    await screen.findAllByText("Mid-year examination");
    await user.type(screen.getByLabelText("Search examinations"), "Mid-year");
    await user.selectOptions(screen.getByLabelText("Status"), "ACTIVE");
    await waitFor(() => expect(examinationsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: "Mid-year", status: "ACTIVE" })));
    await user.click(screen.getAllByRole("button", { name: "Next" }).at(-1));
    await waitFor(() => expect(examinationsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it("creates an examination from academic-year and term records with validated dates", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: "Create examination" }));
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(await within(dialog).findByLabelText("Select academic year"), yearId);
    await user.selectOptions(await within(dialog).findByLabelText("Select academic term"), termId);
    await user.type(within(dialog).getByLabelText("Examination title"), "  Term assessment  ");
    await user.type(within(dialog).getByLabelText("Start date (optional)"), "2026-03-01");
    await user.type(within(dialog).getByLabelText("End date (optional)"), "2026-03-10");
    await user.click(within(dialog).getByRole("button", { name: "Save examination" }));
    await waitFor(() => expect(examinationsApi.create).toHaveBeenCalledWith({
      academic_year_id: yearId, term_id: termId, title: "Term assessment",
      starts_on: "2026-03-01", ends_on: "2026-03-10",
    }));
  });

  it("surfaces backend creation errors without a success state", async () => {
    const user = userEvent.setup();
    examinationsApi.create.mockRejectedValueOnce({ message: "Year is closed" });
    mount();
    await user.click(screen.getByRole("button", { name: "Create examination" }));
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(await within(dialog).findByLabelText("Select academic year"), yearId);
    await user.selectOptions(await within(dialog).findByLabelText("Select academic term"), termId);
    await user.type(within(dialog).getByLabelText("Examination title"), "Term assessment");
    await user.click(within(dialog).getByRole("button", { name: "Save examination" }));
    expect(await within(dialog).findByText("Year is closed")).toBeTruthy();
  });

  it("lets administrators require both fees for an active examination", async () => {
    const user = userEvent.setup();
    examinationsApi.get.mockResolvedValue({ data: { ...examination, status: "ACTIVE", fee_clearance_policy: "NONE" } });
    mount(`/examinations/${examId}`);
    await user.selectOptions(await screen.findByLabelText("Required fees"), "BOTH");
    await user.click(screen.getByRole("button", { name: "Save clearance" }));
    await waitFor(() => expect(examinationsApi.setClearance).toHaveBeenCalledWith(examId, "BOTH"));
  });

  it("updates metadata and confirms lifecycle transitions before calling the backend", async () => {
    const user = userEvent.setup();
    examinationsApi.get.mockResolvedValueOnce({ data: examination })
      .mockResolvedValueOnce({ data: examination })
      .mockResolvedValue({ data: { ...examination, status: "ACTIVE" } });
    mount(`/examinations/${examId}`);
    await screen.findByRole("heading", { name: "Mid-year examination" });
    await user.click(screen.getByRole("button", { name: "Edit details" }));
    const edit = screen.getByRole("dialog", { name: "Edit examination" });
    await user.clear(within(edit).getByLabelText("Examination title"));
    await user.type(within(edit).getByLabelText("Examination title"), "Updated title");
    await user.click(within(edit).getByRole("button", { name: "Save examination" }));
    await waitFor(() => expect(examinationsApi.update).toHaveBeenCalledWith(examId, expect.objectContaining({ title: "Updated title" })));

    await user.click(await screen.findByRole("button", { name: "Activate" }));
    const confirm = screen.getByRole("dialog", { name: "Activate examination" });
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(examinationsApi.activate).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Activate" }));
    await user.click(within(screen.getByRole("dialog", { name: "Activate examination" })).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationsApi.activate).toHaveBeenCalledWith(examId));
    await screen.findAllByText("ACTIVE", { selector: "span" });
  });

  it("closes only an active examination after confirmation", async () => {
    const user = userEvent.setup();
    examinationsApi.get.mockResolvedValue({ data: { ...examination, status: "ACTIVE" } });
    mount(`/examinations/${examId}`);
    await screen.findByRole("heading", { name: "Mid-year examination" });
    await user.click(screen.getByRole("button", { name: "Close examination" }));
    await user.click(within(screen.getByRole("dialog", { name: "Close examination" })).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationsApi.close).toHaveBeenCalledWith(examId));
  });

  it("restricts class selection to the year and existing division", async () => {
    const user = userEvent.setup();
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getByRole("button", { name: "Add class" }));
    const dialog = screen.getByRole("dialog", { name: "Add participating class" });
    const select = await within(dialog).findByLabelText("Select active class");
    expect(within(select).queryByRole("option", { name: /Grade 2 B/ })).toBeNull();
    expect(within(select).queryByRole("option", { name: /Grade 2 B/ })).toBeNull();
    await user.selectOptions(select, otherClassId);
    await user.click(within(dialog).getByRole("button", { name: "Add class" }));
    await waitFor(() => expect(examinationsApi.addClass).toHaveBeenCalledWith(examId, otherClassId));
  });

  it("configures an offered subject and creates a paper under it", async () => {
    const user = userEvent.setup();
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getAllByRole("button", { name: "Configure class" })[0]);
    await screen.findAllByText("MATH", { selector: "td" });
    await user.click(screen.getByRole("button", { name: "Add offered subject" }));
    const subjectDialog = screen.getByRole("dialog", { name: "Configure class subject" });
    await user.selectOptions(await within(subjectDialog).findByLabelText("Select active subject offering"), allocationId);
    await user.click(within(subjectDialog).getByRole("button", { name: "Add subject" }));
    await waitFor(() => expect(examinationsApi.addSubject).toHaveBeenCalledWith(examId, classId, allocationId));

    await user.click((await screen.findAllByRole("button", { name: "Manage papers" }))[0]);
    const paperDialog = screen.getByRole("dialog", { name: "MATH · Mathematics" });
    await user.click(within(paperDialog).getByRole("button", { name: "Add paper" }));
    const form = screen.getByRole("dialog", { name: "Add paper" });
    await user.type(within(form).getByLabelText("Paper code"), "p1");
    await user.type(within(form).getByLabelText("Paper name"), "Written paper");
    await user.type(within(form).getByLabelText("Maximum marks"), "100");
    await user.click(within(form).getByRole("button", { name: "Save paper" }));
    await waitFor(() => expect(examinationsApi.createPaper).toHaveBeenCalledWith(examId, classId, subjectId, expect.objectContaining({
      paper_code: "P1", title: "Written paper", maximum_marks: 100,
    })));
  });

  it("removes class participation only after confirmation and surfaces backend conflicts", async () => {
    const user = userEvent.setup();
    examinationsApi.removeClass.mockRejectedValueOnce({ message: "Class has assessment history" });
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    const dialog = screen.getByRole("dialog", { name: "Remove class participation" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(await within(dialog).findByText("Class has assessment history")).toBeTruthy();
    expect(examinationsApi.removeClass).toHaveBeenCalledWith(examId, classId);
  });

  it("updates a paper through the supported patch route", async () => {
    const user = userEvent.setup();
    examinationsApi.papers.mockResolvedValue(page([paper]));
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getAllByRole("button", { name: "Configure class" })[0]);
    await screen.findAllByText("MATH", { selector: "td" });
    await user.click((await screen.findAllByRole("button", { name: "Manage papers" }))[0]);
    const subjectDialog = screen.getByRole("dialog", { name: "MATH · Mathematics" });
    await user.click((await within(subjectDialog).findAllByRole("button", { name: "Edit" }))[0]);
    const form = screen.getByRole("dialog", { name: "Edit paper" });
    await user.clear(within(form).getByLabelText("Maximum marks"));
    await user.type(within(form).getByLabelText("Maximum marks"), "80");
    await user.click(within(form).getByRole("button", { name: "Save paper" }));
    await waitFor(() => expect(examinationsApi.updatePaper).toHaveBeenCalledWith(examId, classId, subjectId, paper.id, expect.objectContaining({
      maximum_marks: 80,
    })));
  });

  it("initializes rosters and submits an audited draft-only correction", async () => {
    const user = userEvent.setup();
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getAllByRole("button", { name: "Configure class" })[0]);
    await user.click(await screen.findByRole("button", { name: "Learner roster" }));
    await screen.findAllByText("A-001");
    await user.click(screen.getByRole("button", { name: "Initialize from placements" }));
    await user.click(within(screen.getByRole("dialog", { name: "Initialize roster" })).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(examinationsApi.initializeRoster).toHaveBeenCalledWith(examId, classId));
    await user.click((await screen.findAllByRole("button", { name: "Correct entry" }))[0]);
    const correctionDialog = screen.getByRole("dialog", { name: "Correct roster entry · A-001" });
    await user.selectOptions(await within(correctionDialog).findByLabelText("Select learner"), secondLearnerId);
    await user.selectOptions(await within(correctionDialog).findByLabelText("Historical placement for this class and academic year"), secondPlacementId);
    await user.type(within(correctionDialog).getByLabelText("Audit reason"), "Verified historical placement");
    await user.click(within(correctionDialog).getByRole("button", { name: "Save audited correction" }));
    await waitFor(() => expect(examinationsApi.correctRoster).toHaveBeenCalledWith(examId, classId, rosterId, {
      learner_id: secondLearnerId, placement_id: secondPlacementId, reason: "Verified historical placement",
    }));
  });

  it("creates assessment weights only when selected periods total 100 percent", async () => {
    const user = userEvent.setup();
    const previousExam = { ...examination, id: "13131313-1624-4ba2-832e-9058181458b3", title: "CAT", starts_on: "2026-02-01", ends_on: "2026-02-02" };
    const previousSubject = { ...subject, id: otherSubjectId, examination_id: previousExam.id };
    examinationsApi.list.mockResolvedValue(page([examination, previousExam]));
    examinationsApi.classes.mockResolvedValue(page([participation]));
    examinationsApi.subjects.mockImplementation(async (id) => page([id === previousExam.id ? previousSubject : subject]));
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Classes & configuration" }));
    await screen.findAllByText("Grade 1 A");
    await user.click(screen.getAllByRole("button", { name: "Configure class" })[0]);
    await screen.findAllByText("MATH", { selector: "td" });
    await user.click(screen.getAllByRole("button", { name: "Assessment weights" }).at(-1));
    const dialog = await screen.findByRole("dialog", { name: "Create assessment weight version" });
    const cat = await within(dialog).findByRole("checkbox", { name: /CAT/ });
    const midyear = within(dialog).getByRole("checkbox", { name: /Mid-year examination/ });
    await user.click(cat);
    await user.click(midyear);
    const weightInputs = within(dialog).getAllByLabelText("Weight %");
    await user.type(weightInputs[0], "40");
    await user.type(weightInputs[1], "60");
    const future = new Date();
    future.setDate(future.getDate() + 10);
    const effectiveDate = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, "0")}-${String(future.getDate()).padStart(2, "0")}`;
    await user.type(within(dialog).getByLabelText("Effective from"), effectiveDate);
    await user.click(within(dialog).getByRole("button", { name: "Finalize new version" }));
    await waitFor(() => expect(examinationsApi.createWeightScheme).toHaveBeenCalledWith(examId, expect.objectContaining({
      term_id: termId, class_subject_allocation_id: allocationId,
      allocations: expect.arrayContaining([
        { examination_subject_id: otherSubjectId, weight_percentage: 60 },
        { examination_subject_id: subjectId, weight_percentage: 40 },
      ]),
    })));
  });

  it("shows exact saved allocations, including rows from other examinations in the term", async () => {
    const user = userEvent.setup();
    examinationsApi.weights.mockResolvedValue(page([{ id: "scheme-id", class_subject_allocation_id: allocationId, version: 2, status: "FINALIZED", effective_from: "2030-01-01", effective_to: null, finalized_at: "2029-12-01T00:00:00.000Z" }]));
    examinationsApi.weightScheme.mockResolvedValue({
      data: {
        id: "scheme-id",
        term_id: termId,
        academic_year_id: yearId,
        class_subject_allocation_id: allocationId,
        version: 2,
        effective_from: "2030-01-01",
        effective_to: null,
        status: "FINALIZED",
        finalized_at: "2029-12-01T00:00:00.000Z",
        allocations: [
          { examination_subject_id: subjectId, subject_id: subject.subject_id, subject_name: "Mathematics", subject_code: "MATH", weight_percentage: "60.0000" },
          { examination_subject_id: otherSubjectId, subject_id: otherSubjectId, subject_name: "Other period", subject_code: "OTH", weight_percentage: "40.0000" },
        ],
      },
    });
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));
    await screen.findAllByText("Version");
    expect(screen.queryByText(/omits allocation rows/)).toBeNull();

    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 2/i }))[0]);
    const dialog = await screen.findByRole("dialog", { name: /weight scheme version 2/i });
    expect((await within(dialog).findAllByText("60.0000%")).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("40.0000%").length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("Mathematics").length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("Other period").length).toBeGreaterThan(0);
    expect(examinationsApi.weightScheme).toHaveBeenCalledWith(examId, "scheme-id");
  });

  it("scheme detail shows loading, error and empty allocation states", async () => {
    const user = userEvent.setup();
    examinationsApi.weights.mockResolvedValue(page([{ id: "scheme-id", class_subject_allocation_id: allocationId, version: 2, status: "FINALIZED", effective_from: "2030-01-01", effective_to: null }]));
    examinationsApi.weightScheme.mockImplementation(() => new Promise(() => {}));
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));
    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 2/i }))[0]);
    expect(await screen.findByText(/loading scheme details/i)).toBeTruthy();
    cleanup();

    examinationsApi.weightScheme.mockRejectedValue({ status: 404, message: "Assessment weight scheme not found" });
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));
    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 2/i }))[0]);
    expect(await screen.findByText(/assessment weight scheme not found/i)).toBeTruthy();
    cleanup();

    examinationsApi.weightScheme.mockResolvedValue({
      data: { id: "scheme-id", version: 2, status: "FINALIZED", effective_from: "2030-01-01", effective_to: null, finalized_at: null, class_subject_allocation_id: allocationId, allocations: [] },
    });
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));
    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 2/i }))[0]);
    expect(await screen.findByText(/no allocation rows were returned/i)).toBeTruthy();
  });

  it("switching between schemes never shows the previous scheme's allocations", async () => {
    const user = userEvent.setup();
    examinationsApi.weights.mockResolvedValue(page([
      { id: "scheme-1", class_subject_allocation_id: allocationId, version: 1, status: "FINALIZED", effective_from: "2030-01-01", effective_to: null },
      { id: "scheme-2", class_subject_allocation_id: allocationId, version: 2, status: "FINALIZED", effective_from: "2030-02-01", effective_to: null },
    ]));
    examinationsApi.weightScheme.mockImplementation(async (_examId, schemeId) => ({
      data: {
        id: schemeId,
        class_subject_allocation_id: allocationId,
        version: schemeId === "scheme-1" ? 1 : 2,
        status: "FINALIZED",
        effective_from: "2030-01-01",
        effective_to: null,
        finalized_at: "2029-12-01T00:00:00.000Z",
        allocations: [{ examination_subject_id: subjectId, subject_id: subject.subject_id, subject_name: "Mathematics", subject_code: "MATH", weight_percentage: schemeId === "scheme-1" ? "11.0000" : "22.0000" }],
      },
    }));
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));

    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 1/i }))[0]);
    let dialog = await screen.findByRole("dialog", { name: /weight scheme version 1/i });
    expect((await within(dialog).findAllByText("11.0000%")).length).toBeGreaterThan(0);
    await user.keyboard("{Escape}");

    await user.click((await screen.findAllByRole("button", { name: /view allocations for version 2/i }))[0]);
    dialog = await screen.findByRole("dialog", { name: /weight scheme version 2/i });
    expect((await within(dialog).findAllByText("22.0000%")).length).toBeGreaterThan(0);
    expect(within(dialog).queryAllByText("11.0000%")).toHaveLength(0);
  });

  it("does not request scheme details when the weights list itself is forbidden", async () => {
    const user = userEvent.setup();
    examinationsApi.weights.mockRejectedValue({ status: 403, message: "School administrator access is required" });
    mount(`/examinations/${examId}`);
    await user.click(await screen.findByRole("button", { name: "Assessment weights" }));
    expect(await screen.findByText(/school administrator access is required/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /view allocations/i })).toBeNull();
    expect(examinationsApi.weightScheme).not.toHaveBeenCalled();
  });
});

describe("examination navigation permissions", () => {
  it("shows administration navigation for administrators, including multi-role accounts", () => {
    useAuth.mockReturnValue({ role: "TEACHER", roles: ["TEACHER", "SCHOOL_ADMIN"], user: { email: "multi@example.test" }, logout: vi.fn() });
    render(<MemoryRouter><Sidebar open={false} collapsed={false} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Examinations/ })).toBeTruthy();
  });

  it("does not expose examination administration to teachers and blocks their route", () => {
    useAuth.mockReturnValue({ role: "TEACHER", roles: ["TEACHER"], user: { email: "teacher@example.test" }, isAuthenticated: true, isLoading: false, logout: vi.fn() });
    render(<MemoryRouter initialEntries={["/admin"]}>
      <Sidebar open={false} collapsed={false} />
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN"]} />}>
          <Route path="/admin" element={<p>Examination configuration</p>} />
        </Route>
        <Route path="/unauthorized" element={<p>Unauthorized</p>} />
      </Routes>
    </MemoryRouter>);
    expect(screen.queryByRole("link", { name: /Examinations/ })).toBeNull();
    expect(screen.getByText("Unauthorized")).toBeTruthy();
  });
});

it("routes a division row directly to its saved plan", async () => {
  examinationsApi.list.mockResolvedValue(page([{ ...examination, workflow: "DIVISION" }]));
  mount();
  await userEvent.setup().click((await screen.findAllByRole("button", { name: "View division plan" }))[0]);
  expect(await screen.findByText("Division plan destination")).toBeTruthy();
  expect(examinationsApi.get).not.toHaveBeenCalled();
});

it("redirects old division bookmarks before showing class actions", async () => {
  examinationsApi.get.mockResolvedValue({ data: { ...examination, workflow: "DIVISION" } });
  mount("/examinations/" + examId);
  expect(await screen.findByText("Division plan destination")).toBeTruthy();
  expect(examinationsApi.activate).not.toHaveBeenCalled();
});

it("filters the examination directory by workflow on the server", async () => {
  const u = userEvent.setup();
  mount();
  await u.click(screen.getByRole("button", { name: "Division only" }));
  await waitFor(() => expect(examinationsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ workflow: "DIVISION", page: 1 })));
  await u.click(screen.getByRole("button", { name: "All exams" }));
  expect(examinationsApi.list.mock.calls.at(-1)[0].workflow).toBeUndefined();
});
