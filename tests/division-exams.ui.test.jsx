import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import DivisionExams from "../src/features/examinations/division/DivisionExams";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));
const root = "/examinations/division";
const teacher = { assignment_id: "assignment", teacher_name: "Alice", subject_id: "s" };
const other = { ...teacher, assignment_id: "other", teacher_name: "John" };
const input = {
  template_version_id: "v",
  term_id: "t",
  starts_on: "2027-01-10",
  ends_on: "2027-01-11",
  title: "Opener",
  assignment_ids: [],
};
function plan(examiner) {
  return {
    ...input,
    division_id: "d",
    fee_clearance_policy: "BOTH",
    valid: !!examiner,
    preview_token: examiner?.assignment_id || "invalid",
    classes: [
      {
        class_id: "room",
        grade_name: "Grade 5",
        class_name: "East",
        learner_count: 35,
        subjects: [
          {
            code: "SCI",
            name: "Science",
            mode: "INDIVIDUAL",
            components: [{ subject_id: "s", subject_name: "Science", subject_code: "SCI" }],
            papers: [
              {
                maximum_marks: 30,
                subject_ids: ["s"],
                eligible: [teacher, other],
                examiner,
                issue: examiner ? null : "SELECT_EXAMINER",
              },
            ],
          },
        ],
      },
    ],
  };
}
const saved = { ...plan(other), status: "DRAFT", template_version: 2, examination_id: "draft" };
const response = (data) => ({ data: { data, meta: { page: 1, total_pages: 1, total: data.length } } });
beforeEach(() => {
  client.get.mockImplementation(async (path) =>
    response(
      {
        "/academic/divisions": [{ id: "d", name: "Upper", is_active: true }],
        "/academic/years": [{ id: "y", name: "2027" }],
        "/academic/years/y/terms": [
          { id: "t", name: "Term one", starts_on: "2027-01-01", ends_on: "2027-03-31" },
        ],
        "/examinations/templates": [
          {
            id: "v",
            template_id: "parent",
            name: "Opener",
            version: 2,
            code: "OP",
            configuration_version: 3,
            subject_count: 1,
          },
        ],
        "/school/settings/divisions/d/examinations/versions/3": {
          configuration: { primary_color: "#112233" },
        },
        [root]: [],
        [root + "/draft"]: saved,
      }[path],
    ),
  );
  client.post.mockImplementation(async (path, body) =>
    response(path === root ? saved : plan(body.assignment_ids.length ? other : null)),
  );
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(role = "admin", path = root) {
  useAuth.mockReturnValue({ role, user: { id: "user" } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={root + "/:id?"} element={<DivisionExams />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
async function preview() {
  const u = mount();
  for (const [label, value] of [
    ["Division", "d"],
    ["Template", "v"],
    ["Academic year", "y"],
    ["Term", "t"],
  ]) {
    await screen.findByRole("option", { name: { d: "Upper", v: /Opener/, y: "2027", t: "Term one" }[value] });
    await u.selectOptions(screen.getByLabelText(label), value);
    if (value === "d") await u.click(screen.getByText("New division exam"));
  }
  for (const [label, value] of [
    ["Start date", input.starts_on],
    ["End date", input.ends_on],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await u.click(screen.getByText("Preview examination"));
  await screen.findByText("Create division draft");
  return u;
}
it("requires examiner resolution and commits only the refreshed plan", async () => {
  const u = await preview();
  expect(client.post).toHaveBeenCalledWith(root + "/preview", input);
  expect(screen.getByText("Create division draft").disabled).toBe(true);
  await u.selectOptions(screen.getByLabelText(/Examiner for/), "other");
  expect(screen.getByText("Create division draft").disabled).toBe(true);
  await u.click(screen.getByText("Refresh preview"));
  await screen.findByText(/Ready to create/);
  await u.click(screen.getByText("Create division draft"));
  expect(client.post).toHaveBeenLastCalledWith(root, {
    ...input,
    assignment_ids: ["other"],
    preview_token: "other",
  });
  await screen.findByText("John");
  expect(screen.queryByText("Activate")).toBeNull();
});
it("blocks stale retries and preserves setup", async () => {
  client.post
    .mockResolvedValueOnce(response(plan(teacher)))
    .mockRejectedValueOnce({ status: 409, message: "Preview again" });
  const u = await preview();
  await u.click(screen.getByText("Create division draft"));
  await screen.findByText("Preview again");
  expect(screen.getByText("Create division draft").disabled).toBe(true);
  await u.click(screen.getByText("Edit setup"));
  expect(screen.getByLabelText("Exam title").value).toBe("Opener");
});
it.each(["teacher", "learner", "parent"])("keeps %s out of division management", (role) => {
  mount(role);
  expect(client.get).not.toHaveBeenCalled();
});
it("requires confirmation before activating a division draft", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  client.post.mockResolvedValueOnce(response({ status: "ACTIVE" }));
  const u = mount("admin", root + "/draft");
  await u.click(await screen.findByText("Activate division exam"));
  expect(client.post).not.toHaveBeenCalled();
  await u.click(screen.getByText("Confirm activation"));
  expect(client.post).toHaveBeenCalledWith(root + "/draft/activate", {});
  await screen.findByText("View division papers");
});

it("edits the existing division clearance policy through the shared endpoint", async () => {
  client.patch.mockResolvedValue(response({ id: "draft", fee_clearance_policy: "EXAM" }));
  const u = mount("admin", root + "/draft");
  const policy = await screen.findByLabelText("Required fees");
  expect(policy.value).toBe("BOTH");
  await u.selectOptions(policy, "EXAM");
  await u.click(screen.getByRole("button", { name: "Save clearance" }));
  expect(client.patch).toHaveBeenCalledWith("/examinations/draft/clearance", { policy: "EXAM" });
});
