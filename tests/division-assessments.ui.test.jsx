import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import DivisionAssessments from "../src/features/assessments/DivisionAssessments";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const root = "/assessments/division/papers";
const learner = {
  learner_id: "1",
  first_name: "Mary",
  last_name: "A",
  fee_cleared: true,
  assessment_outcome: null,
  marks_obtained: null,
};
const paper = {
  paper_id: "p",
  revision: "9007199254740993",
  maximum_marks: 30,
  status: "DRAFT",
  class_name: "East",
  examiner_eligible: true,
  subject: { name: "Math", components: [{ subject_name: "Math", subject_code: "M" }] },
  roster: [learner],
};
const response = (data) => ({ data: { data } });
function mount(role = "teacher", changes = {}, path = "/assessments/division/p") {
  useAuth.mockReturnValue({ role, user: { id: "u" } });
  client.get.mockImplementation(async (url) =>
    response(
      url === root
        ? [paper]
        : url.endsWith("history")
          ? [{ revision: "2", assessment_outcome: "ASSESSED", marks_obtained: 12 }]
          : { ...paper, ...changes },
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/assessments/division/:paperId?" element={<DivisionAssessments />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  client.post.mockResolvedValue(response({ status: "DRAFT", revision: "9007199254740994" }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("opens the teacher directory and skips locked learners with Enter", async () => {
  const u = mount(
    "teacher",
    {
      roster: [
        learner,
        { ...learner, first_name: "Bob", fee_cleared: false, learner_id: "2" },
        { ...learner, first_name: "Jay", learner_id: "3" },
      ],
    },
    "/assessments/division",
  );
  await u.click(await screen.findByText(/Math · M/));
  const mark = await screen.findByLabelText("Marks for Mary A");
  expect(screen.getByLabelText("Marks for Bob A").disabled).toBe(true);
  mark.focus();
  await u.keyboard("{Enter}");
  expect(document.activeElement).toBe(screen.getByLabelText("Marks for Jay A"));
  expect(screen.getByText("Submit paper").disabled).toBe(true);
});
it("autosaves zero and submits with the returned revision", async () => {
  const u = mount();
  const field = await screen.findByLabelText("Marks for Mary A");
  fireEvent.change(field, { target: { value: "31" } });
  expect(screen.getByText("Save now").disabled).toBe(true);
  fireEvent.change(field, { target: { value: "0" } });
  await waitFor(() => expect(screen.getByText("Submit paper").disabled).toBe(false), { timeout: 5000 });
  expect(client.post).toHaveBeenCalledWith(root + "/p/batch", {
    expected_revision: paper.revision,
    entries: [{ learner_id: "1", assessment_outcome: "ASSESSED", marks_obtained: 0, reason: null }],
  });
  client.post.mockResolvedValueOnce(response({ status: "SUBMITTED", revision: "9007199254740995" }));
  await u.click(screen.getByText("Submit paper"));
  await u.click(screen.getByText("Confirm submit"));
  await waitFor(() => expect(field.disabled).toBe(true));
  expect(client.post).toHaveBeenLastCalledWith(root + "/p/submit", { expected_revision: "9007199254740994" });
});
it("keeps newer edits through an in-flight save and pauses on a conflict", async () => {
  let finish;
  client.post
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockRejectedValueOnce({ message: "Paper changed", status: 409 });
  const u = mount();
  const field = await screen.findByLabelText("Marks for Mary A");
  fireEvent.change(field, { target: { value: "21" } });
  await u.click(screen.getByText("Save now"));
  fireEvent.change(field, { target: { value: "23" } });
  finish(response({ revision: "7", status: "DRAFT" }));
  await waitFor(() => expect(screen.getByText("Save now").disabled).toBe(false));
  expect(field.value).toBe("23");
  await u.click(screen.getByText("Save now"));
  await screen.findByRole("alert");
  expect(field.value).toBe("23");
  expect(screen.getByText("Save now").disabled).toBe(true);
  expect(client.post.mock.calls[1][1].expected_revision).toBe("7");
});
it("requires reasons for exceptions and blocks incomplete submission", async () => {
  const u = mount();
  await u.selectOptions(await screen.findByLabelText("Outcome for Mary A"), "INCOMPLETE");
  expect(screen.getByText("Save now").disabled).toBe(true);
  await u.type(screen.getByLabelText("Reason for Mary A"), "Pending");
  await u.click(screen.getByText("Save now"));
  expect(screen.getByText("Submit paper").disabled).toBe(true);
});
it("allows only reasoned reopening and read-only mark history for administrators", async () => {
  const u = mount("admin", { status: "SUBMITTED" });
  expect((await screen.findByLabelText("Marks for Mary A")).disabled).toBe(true);
  client.post.mockResolvedValueOnce(response({ revision: "9", status: "REOPENED" }));
  await u.click(screen.getByText("Reopen paper"));
  expect(screen.getByText("Confirm reopen").disabled).toBe(true);
  await u.type(screen.getByLabelText("Reason for reopening"), "Correction");
  await u.click(screen.getByText("Confirm reopen"));
  expect(client.post).toHaveBeenCalledWith(root + "/p/reopen", {
    reason: "Correction",
    expected_revision: paper.revision,
  });
  await u.click(screen.getByText("Mark history"));
  await screen.findByText("ASSESSED · 12");
  expect(screen.getByLabelText("Marks for Mary A").disabled).toBe(true);
});
it.each(["parent", "learner"])("does not load rosters for %s", (role) => {
  mount(role);
  expect(client.get).not.toHaveBeenCalled();
});

it("returns teachers to their filtered list without admin links", async () => {
  const u = mount("teacher", {}, "/assessments/division?exam=ex");
  await u.selectOptions(screen.getByLabelText("Paper status"), "DRAFT");
  await u.click(await screen.findByText(/Math · M/));
  const back = await screen.findByRole("link", { name: "Division papers" });
  expect(back.getAttribute("href")).toBe("/assessments/division?exam=ex&status=DRAFT");
  await u.click(back);
  expect(screen.getByLabelText("Paper status").value).toBe("DRAFT");
  expect(screen.queryByLabelText("Division examination workflow")).toBeNull();
});

it("connects admin paper monitoring with the same exam plan and results", async () => {
  mount("admin", {}, "/assessments/division?exam=ex");
  expect(screen.getByRole("link", { name: "Exam plan" }).getAttribute("href")).toBe("/examinations/division/ex");
  expect(screen.getByRole("link", { name: "Results and ranking" }).getAttribute("href")).toBe("/division-results/ex");
});

it("reveals fee holds hidden by search without changing marks", async () => {
  const u = mount("teacher", { roster: [learner, { ...learner, learner_id: "2", first_name: "Jay", fee_cleared: false }] });
  await u.type(await screen.findByLabelText("Find learner"), "Mary");
  await u.click(screen.getByText("Review fee holds"));
  expect(screen.getByLabelText("Marks for Jay A").disabled).toBe(true);
  expect(screen.queryByLabelText("Marks for Mary A")).toBeNull();
  await u.click(screen.getByText("Show full roster"));
  expect(screen.getByLabelText("Marks for Mary A")).toBeTruthy();
  expect(client.post).not.toHaveBeenCalled();
});
