import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import TermResults from "../src/features/results/division/TermResults";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
const base = "/results/term/d/t";
const sources = ["Opener", "Midterm", "Final"].map((title, i) => ({
  title,
  examination_id: String(i),
  version: 1,
  current: true,
  weight_percentage: [20, 30, 50][i],
  percentage: [80, 70, 90][i],
  contribution: [16, 21, 45][i],
}));
const exams = sources.map(({ examination_id, weight_percentage }) => ({ examination_id, weight_percentage }));
const band = { code: "EE" };
const snapshot = {
  level: "UPPER_PRIMARY",
  sources,
  classes: [{ class_id: "c", class_name: "East", grade_level_id: "g", grade_name: "Grade 4" }],
  subjects: [{ name: "Math", code: "M" }],
  learners: [
    {
      first_name: "Sam",
      last_name: "Test",
      admission_number: "A1",
      learner_id: "l",
      class_id: "c",
      grade_level_id: "g",
      band,
      mean_percentage: 82,
      total_marks: 82,
      maximum_marks: 100,
      grade_rank: 1,
      class_rank: 1,
      subjects: [{ name: "Math", code: "M", percentage: 82, band, mode: "TERM_WEIGHTED", sources }],
    },
  ],
};
let plan, ready;
function mount(role = "SCHOOL_ADMIN") {
  useAuth.mockReturnValue({ role, user: { id: "admin" } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <TermResults />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
async function open() {
  mount();
  const u = userEvent.setup();
  for (const [label, value] of [
    ["Junior", "d"],
    ["2027", "y"],
    ["Term one", "t"],
  ]) {
    const option = await screen.findByRole("option", { name: label });
    await u.selectOptions(option.parentElement, value);
  }
  return u;
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  plan = { version: 1, exams, reason: "Approved" };
  ready = {
    plan_version: 1,
    sources,
    blockers: [],
    ready: true,
    current: false,
    source_token: "reviewed",
    latest_version: 0,
  };
  client.get.mockImplementation(async (path) => {
    const result = {
      version: 1,
      plan_version: 1,
      source_token: "reviewed",
      current: true,
      snapshot,
      calculated_at: "2027-03-01",
    };
    const data = {
      "/academic/divisions": [{ id: "d", name: "Junior" }],
      "/academic/years": [{ id: "y", name: "2027" }],
      "/academic/years/y/terms": [{ id: "t", name: "Term one" }],
      "/examinations/division": sources,
      [base + "/plan"]: plan,
      [base + "/readiness"]: ready,
      [base + "/current"]: result,
      [base + "/versions"]: [result],
      [base + "/versions/1"]: result,
      [base + "/plan/versions"]: [plan],
    }[path];
    if (data === undefined) throw Error(path);
    return { data: { data, meta: { total_pages: 1 } } };
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("requires exact weights and saves numeric values with the initial version", async () => {
  plan = null;
  client.put.mockImplementation(async (_, body) => ({ data: { data: (plan = { ...body, version: 1 }) } }));
  const u = await open();
  await u.click(await screen.findByText("Create plan"));
  await u.type(screen.getByLabelText("Reason for this plan"), "Approved");
  for (const e of sources) {
    await u.click(screen.getByText(e.title));
    expect(screen.getByText("Save plan").disabled).toBe(true);
    await u.type(screen.getByLabelText(e.title + " weight"), String(e.weight_percentage));
  }
  await u.click(screen.getByText("Save plan"));
  await screen.findByText("Calculate term results");
  expect(client.put).toHaveBeenCalledWith(base + "/plan", { expected_version: 0, reason: "Approved", exams });
});
it("calculates only from the reviewed token and displays exact source contributions", async () => {
  client.post.mockImplementation(async () => {
    ready = { ...ready, current: true, latest_version: 1 };
    return { data: { data: { version: 1 } } };
  });
  const u = await open();
  await u.click(await screen.findByText("Calculate term results"));
  expect(client.post).not.toHaveBeenCalled();
  await u.click(screen.getByText("Confirm calculation"));
  await u.click((await screen.findAllByText("Sam Test"))[0]);
  expect(client.post).toHaveBeenCalledWith(base + "/calculate", { source_token: "reviewed" });
  expect(screen.getByText(/45.00 percentage points/)).toBeTruthy();
});
it("keeps blocked results out of current view and supports historical review", async () => {
  ready = {
    ...ready,
    ready: false,
    latest_version: 1,
    blockers: [{ examination_id: "0", code: "EXAM_STALE" }],
  };
  const u = await open();
  await screen.findByText("Recalculate individual results.");
  expect(screen.getByText("Calculate term results").disabled).toBe(true);
  expect(client.get).not.toHaveBeenCalledWith(base + "/current");
  await u.click(screen.getByText("Result history"));
  await u.click(await screen.findByText(/View version 1/));
  await screen.findAllByText("Sam Test");
});
it("retains stale drafts and prevents resubmission", async () => {
  client.put.mockImplementation(async () => {
    plan = { ...plan, version: 2 };
    throw Error("Conflict");
  });
  const u = await open();
  const edit = await screen.findByText("Edit weights");
  await waitFor(() => expect(edit.disabled).toBe(false));
  await u.click(edit);
  await u.type(screen.getByLabelText("Reason for this plan"), "Revision");
  await u.click(screen.getByText("Save plan"));
  await screen.findByText(/A newer plan/);
  expect(screen.getByText("Save plan").disabled).toBe(true);
});
it.each(["teacher", "guardian", "learner"])("denies %s without loading data", (role) => {
  mount(role);
  expect(client.get).not.toHaveBeenCalled();
});
