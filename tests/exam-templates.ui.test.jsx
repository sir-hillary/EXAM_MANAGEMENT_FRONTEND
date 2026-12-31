import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import ExamTemplates from "../src/features/examinations/templates/ExamTemplates";
import { draftOf, draftError, toPayload } from "../src/features/examinations/templates/templateRules";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));

const root = "/examinations/templates";
const division = { id: "d", name: "Upper", code: "UP", is_active: true };
const config = { id: "cfg", division_id: "d", version: 2, bands: [{}], level: "UPPER_PRIMARY" };
const subjects = [
  { id: "s", name: "Science", code: "SCI", is_active: true },
  { id: "a", name: "Agriculture", code: "AG", is_active: true },
];
const components = subjects.map((s, i) => ({
  subject_id: s.id,
  subject_name: s.name,
  subject_code: s.code,
  maximum_marks: i ? 50 : 30,
}));
const template = {
  template_id: "t",
  id: "v2",
  version: 2,
  configuration_id: "cfg",
  configuration_version: 2,
  name: "Midterm",
  code: "MID",
  created_at: "2027-01-10",
  subject_count: 1,
  examiner_count: 0,
  examiners: [],
  subjects: [{ code: "INT", name: "Integrated", mode: "COMBINED", components }],
};
const grades = [{ id: "g", name: "Grade 5", is_active: true }];
const response = (data, total_pages = 1) => ({
  data: { data, meta: { page: 1, total: data.length, total_pages } },
});
function mount(role = "admin") {
  useAuth.mockReturnValue({ user: { id: "u" }, roles: [role], role });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ExamTemplates />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
async function library() {
  const u = mount();
  await u.selectOptions(
    await screen.findByLabelText("Division"),
    await screen.findByRole("option", { name: "Upper" }),
  );
  await screen.findByText("New template");
  return u;
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  client.get.mockImplementation(async (path, { params } = {}) => {
    const routes = {
      "/academic/divisions": [division],
      "/school/settings/divisions/d/examinations": { division, configuration: config },
      "/academic/divisions/d/grades": grades,
      "/academic/classes": [
        {
          id: "c",
          name: "East",
          academic_year_code: "2027",
          grade_level_id: "g",
          academic_year_id: "y",
          is_active: true,
        },
      ],
      "/academic/years/y": { starts_on: "2027-01-01", ends_on: "2027-12-31" },
      "/teaching/teachers": [{ id: "teacher", is_active: true, first_name: "Alice", last_name: "Kamau" }],
      "/teaching/offerings": subjects.map((s) => ({
        id: "o" + s.id,
        subject_id: s.id,
        subject_name: s.name,
        is_active: true,
        subject_is_active: true,
      })),
      "/teaching/offerings/os/assignments": [
        {
          id: "assignment",
          teacher_id: "teacher",
          teacher_name: "Alice",
          subject_id: "s",
          class_id: "c",
          starts_on: "2027-01-01",
          ends_on: null,
        },
        {
          id: "expired",
          teacher_id: "teacher",
          teacher_name: "Expired",
          subject_id: "s",
          class_id: "c",
          starts_on: "2027-01-01",
          ends_on: "2027-01-30",
        },
      ],
      [root]: [template],
      [root + "/t"]: template,
      [root + "/t/versions"]: [{ ...template, id: "v1", version: 1 }],
      [root + "/t/versions/1"]: { ...template, id: "v1", version: 1, configuration_version: 1 },
    };
    if (path === "/teaching/subjects") return response([subjects[params.page - 1]], 2);
    if (!(path in routes)) throw new Error(path);
    return response(routes[path]);
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it.each(["teacher", "parent", "learner"])("denies template discovery for %s", (role) => {
  mount(role);
  expect(client.get).not.toHaveBeenCalled();
  expect(screen.queryByText("New template")).toBeNull();
});
it("builds weighted components with a grade override and rejects totals below 100", async () => {
  const u = await library();
  await u.click(screen.getByText("New template"));
  const fill = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
  fill("Template name", "Midterm");
  fill("Template code", "mid");
  fill("Exam subject name", "Integrated");
  fill("Subject code", "int");
  await u.selectOptions(screen.getByLabelText("Calculation method"), "WEIGHTED");
  await screen.findByRole("option", { name: /Agriculture/ });
  for (const id of ["s", "a"]) await u.selectOptions(screen.getByLabelText("Add teaching subject"), id);
  const setPair = (name, values) =>
    screen.getAllByLabelText(name).forEach((el, i) => fireEvent.change(el, { target: { value: values[i] } }));
  setPair("Maximum marks", ["30", "50"]);
  setPair("Weight (%)", ["40", "50"]);
  await u.selectOptions(screen.getAllByLabelText("Grade override (optional)")[0], "g");
  fill("Grade 5 maximum", "40");
  fill("Reason for change", "Approved");
  expect(screen.getByText("Save template").disabled).toBe(true);
  setPair("Weight (%)", ["40", "60"]);
  client.post.mockResolvedValueOnce(response(template));
  await u.click(screen.getByText("Save template"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(root, {
      name: "Midterm",
      code: "MID",
      division_id: "d",
      configuration_id: "cfg",
      reason: "Approved",
      examiners: [],
      subjects: [
        {
          code: "INT",
          name: "Integrated",
          mode: "WEIGHTED",
          components: [
            {
              subject_id: "s",
              maximum_marks: 30,
              weight_percentage: 40,
              grade_overrides: [{ grade_level_id: "g", maximum_marks: 40 }],
            },
            { subject_id: "a", maximum_marks: 50, weight_percentage: 60 },
          ],
        },
      ],
    }),
  );
});
it("saves only the selected effective assignment and keeps a rejected version draft", async () => {
  const u = await library();
  await u.click(await screen.findByText("Midterm"));
  await u.click(await screen.findByText("Create new version"));
  await u.click(screen.getByText("Add examiner"));
  await screen.findByRole("option", { name: /East/ });
  await u.selectOptions(screen.getByLabelText("Class and year"), "c");
  await u.selectOptions(await screen.findByLabelText("Teaching assignment subject"), "os");
  fireEvent.change(screen.getByLabelText("Exam start"), { target: { value: "2027-02-01" } });
  fireEvent.change(screen.getByLabelText("Exam end"), { target: { value: "2027-02-10" } });
  await u.selectOptions(await screen.findByLabelText("Eligible examiner"), "assignment");
  expect(screen.queryByRole("option", { name: /Expired/ })).toBeNull();
  await u.click(screen.getByText("Nominate teacher"));
  fireEvent.change(screen.getByLabelText("Reason for change"), { target: { value: "Update" } });
  client.post.mockRejectedValueOnce({ status: 409, message: "Template changed" });
  await u.click(screen.getByText("Save new version"));
  await screen.findByText("Reload latest");
  expect(screen.getByLabelText("Reason for change").value).toBe("Update");
  expect(client.post).toHaveBeenCalledWith(root + "/t/versions", {
    expected_version: 2,
    name: "Midterm",
    reason: "Update",
    configuration_id: "cfg",
    subjects: [
      {
        code: "INT",
        name: "Integrated",
        mode: "COMBINED",
        components: [
          { subject_id: "s", maximum_marks: 30 },
          { subject_id: "a", maximum_marks: 50 },
        ],
      },
    ],
    examiners: [
      {
        assignment_id: "assignment",
        starts_on: "2027-02-01",
        ends_on: "2027-02-10",
        exam_subject_code: "INT",
      },
    ],
  });
});
it("uses a pinned historical score preview and clears invalid results", async () => {
  const u = await library();
  await u.click(await screen.findByText("Midterm"));
  await u.click(await screen.findByRole("button", { name: /Version 1/ }));
  await screen.findByText("Return to latest");
  expect(screen.queryByText("Create new version")).toBeNull();
  client.post.mockResolvedValueOnce(response({ percentage: 82.5, band: { code: "EE" } }));
  fireEvent.change(screen.getByLabelText(/Science · out/), { target: { value: "21" } });
  fireEvent.change(screen.getByLabelText(/Agriculture · out/), { target: { value: "45" } });
  await screen.findByText("82.50% · EE");
  expect(client.post).toHaveBeenCalledWith(root + "/t/versions/1/preview", {
    exam_subject_code: "INT",
    scores: [
      { subject_id: "s", marks_obtained: 21 },
      { subject_id: "a", marks_obtained: 45 },
    ],
  });
  fireEvent.change(screen.getByLabelText(/Science · out/), { target: { value: "31" } });
  expect(screen.queryByText("82.50% · EE")).toBeNull();
});
it("keeps a shared maximum separate and prevents duplicate teaching sources", () => {
  const draft = draftOf(template);
  draft.reason = "Update";
  const s = draft.subjects[0];
  s.mode = "SHARED_PAPER";
  s.maximum_marks = 65;
  expect(draftError(draft, subjects, grades)).toBe("");
  expect(toPayload(draft, config, template).subjects[0]).toEqual({
    mode: "SHARED_PAPER",
    name: "Integrated",
    code: "INT",
    maximum_marks: 65,
    components: [{ subject_id: "s" }, { subject_id: "a" }],
  });
  draft.subjects.push({ ...s, code: "OTHER" });
  expect(draftError(draft, subjects, grades)).toMatch(/duplicate/);
});
it("keeps individual maxima when revising, strips snapshots and rejects missing grade maxima", () => {
  const draft = draftOf(template);
  draft.reason = "Revised";
  const s = draft.subjects[0];
  s.mode = "INDIVIDUAL";
  s.components = s.components.slice(0, 1);
  s.components[0].grade_overrides = [{ grade_level_id: "g", maximum_marks: "" }];
  expect(draftError(draft, subjects, grades)).toMatch(/grade overrides/);
  s.components[0].grade_overrides[0].maximum_marks = "45";
  expect(draftError(draft, subjects, grades)).toBe("");
  expect(toPayload(draft, config, template).subjects[0].components).toEqual([
    { subject_id: "s", maximum_marks: 30, grade_overrides: [{ grade_level_id: "g", maximum_marks: 45 }] },
  ]);
});
