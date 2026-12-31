import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import DivisionResults from "../src/features/results/division/DivisionResults";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const base = "/results/division/ex";
const classes = ["East", "West"].map((class_name) => ({
  class_name,
  class_id: class_name,
  grade_name: "Grade 7",
  grade_level_id: "grade",
}));
const subject = {
  name: "Integrated Science",
  mode: "COMBINED",
  code: "SCI",
  components: [
    { subject_id: "s", subject_code: "SC", subject_name: "Science" },
    { subject_id: "a", subject_code: "AG", subject_name: "Agriculture" },
  ],
};
const learners = ["Zoe", "Alice", "Mary"].map((first_name, i) => {
  const percentage = i === 2 ? 70 : 90,
    band = { code: i === 2 ? "ME" : "EE", grade_points: i === 2 ? 6 : 8 };
  return {
    first_name,
    last_name: "Kamau",
    admission_number: "A0" + i,
    learner_id: String(i),
    class_id: i === 0 ? "West" : "East",
    grade_level_id: "grade",
    total_points: band.grade_points,
    mean_percentage: percentage,
    total_marks: percentage,
    maximum_marks: 100,
    class_rank: i === 2 ? 2 : 1,
    grade_rank: i === 2 ? 3 : 1,
    band,
    subjects: [
      {
        ...subject,
        percentage,
        band,
        sources: [
          {
            paper_id: "p",
            subject_ids: ["s"],
            marks_obtained: i === 2 ? 21 : 27,
            maximum_marks: 30,
            assessment_outcome: "ASSESSED",
          },
          {
            paper_id: "q",
            subject_ids: ["a"],
            marks_obtained: i === 2 ? 35 : 45,
            maximum_marks: 50,
            assessment_outcome: "ASSESSED",
          },
        ],
      },
    ],
  };
});
const snapshot = {
  title: "Opener",
  points_enabled: true,
  level: "JUNIOR_SCHOOL",
  classes,
  subjects: [subject],
  learners,
};
const version = { version: 2, source_token: "token", calculated_at: "2027-01-01", current: true, snapshot };
const ready = {
  latest_version: 2,
  current: true,
  source_token: "token",
  classes,
  ready: true,
  paper_count: 4,
  learner_count: 3,
  blockers: [],
};
const plan = { title: "Opener", status: "ACTIVE", examination_id: "ex", division_id: "d", class_count: 2 };
const response = (data) => ({ data: { data, meta: { total: data.length, total_pages: 1, page: 1 } } });
let state, current;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  state = ready;
  current = version;
  client.get.mockImplementation(async (path) =>
    response(
      {
        [base + "/readiness"]: state,
        [base + "/current"]: current,
        [base + "/versions"]: [version, { ...version, version: 1 }],
        [base + "/versions/1"]: {
          ...version,
          current: false,
          version: 1,
          snapshot: { ...snapshot, points_enabled: false, level: "UPPER_PRIMARY" },
        },
        "/examinations/division/ex": plan,
        "/examinations/division": [plan],
        "/academic/divisions": [{ id: "d", name: "Junior" }],
        "/assessments/division/papers": [{ paper_id: "p", subject }],
      }[path],
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(role = "admin", url = "/division-results/ex") {
  useAuth.mockReturnValue({ role, user: { id: "admin" } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/division-results/:id?" element={<DivisionResults />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it("opens a division exam and keeps original rank after filtering in fullscreen", async () => {
  const u = mount("SCHOOL_ADMIN", "/division-results");
  await u.click(await screen.findByText("Opener"));
  await screen.findByText("Current results · Version 2");
  await u.selectOptions(screen.getByLabelText("Class or stream"), "East");
  await u.type(screen.getByLabelText("Find learner"), "A02");
  await u.click(screen.getByText("Fullscreen"));
  const grid = within(screen.getByRole("table"));
  expect(grid.getByText("Integrated Science %")).toBeTruthy();
  expect(grid.queryByText("Alice Kamau")).toBeNull();
  expect(grid.getByText("Points")).toBeTruthy();
  expect(grid.getByText("3")).toBeTruthy();
  await u.click(grid.getByText("Mary Kamau"));
  expect(screen.getByText("21 / 30")).toBeTruthy();
  expect(screen.getByText("Agriculture")).toBeTruthy();
  await u.click(screen.getByText("Close"));
  await u.click(screen.getByText("Exit fullscreen"));
  expect(screen.getByLabelText("Find learner").value).toBe("A02");
});
it("shows paper blockers and never requests stale current results", async () => {
  state = {
    ...ready,
    current: false,
    ready: false,
    blockers: [{ code: "MISSING_ASSESSMENT", count: 2, paper_id: "p", class_id: "West" }],
  };
  mount();
  expect((await screen.findByText("Recalculate results")).disabled).toBe(true);
  await screen.findByText(/Integrated Science/);
  expect(screen.getByText("Inspect paper").getAttribute("href")).toBe("/assessments/division/p?exam=ex");
  expect(client.get).not.toHaveBeenCalledWith(base + "/current");
});
it("sends the reviewed token only after confirmation and loads the new snapshot", async () => {
  state = { ...ready, latest_version: 0, current: false };
  client.post.mockImplementation(async () => {
    state = ready;
    return response(version);
  });
  const u = mount();
  await u.click(await screen.findByText("Calculate results"));
  expect(client.post).not.toHaveBeenCalled();
  await u.click(screen.getByText("Confirm calculation"));
  await screen.findByText("Current results · Version 2");
  expect(client.post).toHaveBeenCalledWith(base + "/calculate", { source_token: "token" });
});
it("refreshes readiness after a stale write without retrying it", async () => {
  state = { ...ready, current: false };
  client.post.mockImplementation(async () => {
    state = { ...state, ready: false };
    throw { status: 409, message: "Source changed" };
  });
  const u = mount();
  await u.click(await screen.findByText("Recalculate results"));
  await u.click(screen.getByText("Confirm calculation"));
  await screen.findByText("Source changed");
  await waitFor(() => expect(screen.getByText("Recalculate results").disabled).toBe(true));
  expect(client.post).toHaveBeenCalledTimes(1);
});
it("labels old versions and omits points when disabled", async () => {
  const u = mount();
  await u.click(await screen.findByText("Version history"));
  await u.click(await screen.findByText("Version 1"));
  await screen.findByText("Historical results · Version 1");
  expect(screen.queryByText("Points")).toBeNull();
  expect(screen.queryByText("Current results · Version 2")).toBeNull();
  await u.click(screen.getByText("Exit history"));
  await screen.findByText("Current results · Version 2");
});
it("hides a mismatched version even when readiness initially said current", async () => {
  current = { ...version, source_token: "changed" };
  mount();
  await screen.findByText(/Results changed/);
  expect(screen.queryByText("Mary Kamau")).toBeNull();
});
it.each(["teacher", "parent", "learner", "guardian"])("denies %s before fetching", (role) => {
  mount(role);
  expect(client.get).not.toHaveBeenCalled();
});
