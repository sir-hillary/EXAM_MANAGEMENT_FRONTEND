import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import { analyticsFor } from "../src/api/performanceAnalytics.api";
import Analytics from "../src/features/results/division/Analytics";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn() } }));
const stats = {
  learner_count: 2,
  mean_percentage: 75,
  median_percentage: 75,
  lowest_percentage: 70,
  highest_percentage: 80,
  mean_points: 7,
  distribution: [
    { grade: "EE", count: 1, share_percentage: 50 },
    { grade: "ME", count: 1, share_percentage: 50 },
  ],
};
const overall = { ...stats, subjects: [{ ...stats, name: "Science", code: "SCI", mean_percentage: 81 }] };
const grade = { ...overall, grade_name: "Grade 7", grade_level_id: "g" };
const room = { ...grade, class_name: "East", class_id: "c" };
const learners = ["Alice", "Bob"].map((first_name, i) => ({
  first_name,
  last_name: "Test",
  learner_id: String(i),
  admission_number: "A" + i,
  class_id: "c",
  class_rank: i + 1,
  grade_rank: i + 1,
  mean_percentage: 80 - i * 10,
  grade: "EE",
  total_points: 8,
  maximum_marks: 100,
  total_marks: 80 - i * 10,
  subjects: [{ code: "SCI", percentage: 80, grade: "EE" }],
}));
const descriptor = {
  current: true,
  version: 2,
  examination_id: "a",
  title: "Opener",
  calculated_at: "2027-01-10",
  academic_year_id: "y",
  configuration_id: "config",
  division_id: "d",
  term_id: "t",
};
const result = { ...descriptor, snapshot: { ...descriptor, learners } };
const summary = { result: descriptor, points_enabled: true, overall, grades: [grade], classes: [room] };
const respond = (data, meta = { page: 1, total: 2, total_pages: 1 }) => ({ data: { data, meta } });
function mount(role = "admin", value = result, historical = false) {
  useAuth.mockReturnValue({ user: { id: "user" }, role });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Analytics result={value} historical={historical} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("loads on demand and drills down to a subject and class", async () => {
  client.get.mockResolvedValue(respond(summary));
  const u = mount();
  expect(client.get).not.toHaveBeenCalled();
  await u.click(screen.getByText("Performance analytics"));
  await screen.findByText("Grade distribution");
  await u.selectOptions(screen.getByLabelText("Measure"), "SCI");
  await u.selectOptions(screen.getByLabelText("Class filter"), "c");
  expect(screen.getByText("East · Science")).toBeTruthy();
  expect(screen.getByText("Mean points")).toBeTruthy();
  expect(client.get).toHaveBeenCalledOnce();
});
it("keeps historical weighted terms separate from comparisons", async () => {
  const term = { ...descriptor, current: false, examination_id: null };
  client.get.mockResolvedValue(respond({ ...summary, result: term, points_enabled: false }));
  const u = mount("SCHOOL_ADMIN", { ...term, snapshot: { ...term, learners } }, true);
  await u.click(screen.getByText("Performance analytics"));
  await screen.findByText("Grade distribution");
  expect(screen.queryByText("Compare exams")).toBeNull();
  expect(screen.queryByText("Mean points")).toBeNull();
  expect(client.get).toHaveBeenCalledWith(
    "/results/term/d/t/analytics",
    expect.objectContaining({ params: { version: 2 } }),
  );
});
it("prints all learners and subject groups despite a filtered search", async () => {
  const subjects = Array.from({ length: 8 }, (_, i) => ({
    ...overall.subjects[0],
    code: String(i),
    name: "Subject " + i,
  }));
  client.get
    .mockResolvedValueOnce(respond(summary))
    .mockResolvedValueOnce(
      respond({
        ...room,
        result: descriptor,
        points_enabled: true,
        summary: { ...overall, subjects },
        learners: learners.map((l) => ({
          ...l,
          subjects: subjects.map((s) => ({ ...l.subjects[0], code: s.code })),
        })),
      }),
    );
  const u = mount();
  await u.click(screen.getByText("Performance analytics"));
  await u.click(await screen.findByText("Class sheet"));
  await u.type(await screen.findByLabelText("Search class sheet"), "Alice");
  const frame = screen.getByTitle("Printable class sheet");
  expect(frame.contentDocument.querySelectorAll("section")).toHaveLength(2);
  expect(frame.contentDocument.body.textContent).toContain("Bob Test");
  expect(frame.contentDocument.body.textContent).toContain("Subject 7");
  expect(frame.contentDocument.body.textContent).toContain("A4 landscape");
  frame.contentWindow.print = vi.fn();
  await u.click(screen.getByText("Print whole class (2)"));
  expect(frame.contentWindow.print).toHaveBeenCalledOnce();
});
it("rejects stale data and allows retry", async () => {
  client.get
    .mockResolvedValueOnce(respond({ ...summary, result: { ...descriptor, version: 3 } }))
    .mockResolvedValueOnce(respond(summary));
  const u = mount();
  await u.click(screen.getByText("Performance analytics"));
  await screen.findByText(/Results changed/);
  expect(screen.queryByText("Class sheet")).toBeNull();
  await u.click(screen.getByText("Retry"));
  await screen.findByText("Grade distribution");
});
it("requests comparisons in selection order and shows missing scores separately", async () => {
  const other = ["b", "c"].map((examination_id, i) => ({
    ...descriptor,
    examination_id,
    title: i ? "Final" : "Middle",
    status: "ACTIVE",
    starts_on: "2027-01-11",
  }));
  const change = {
    matched: 1,
    baseline_mean: 75,
    comparison_mean: 80,
    change_pp: 5,
    improved: 1,
    declined: 0,
    unchanged: 0,
    baseline_only: 1,
    comparison_only: 0,
    subjects: [{ code: "SCI", baseline_mean: 50, comparison_mean: 60, change_pp: 10 }],
  };
  client.get
    .mockResolvedValueOnce(respond(summary))
    .mockResolvedValueOnce(respond([...other, { ...other[0], title: "Draft", status: "DRAFT" }]))
    .mockResolvedValueOnce(
      respond({
        exams: [descriptor, other[1], other[0]],
        comparisons: [
          { ...change, examination_id: "c" },
          { ...change, examination_id: "b" },
        ],
        learners: [{ ...learners[0], scores: [learners[0], null, { ...learners[0], change_pp: 0 }] }],
      }),
    );
  const u = mount();
  await u.click(screen.getByText("Performance analytics"));
  await u.click(await screen.findByText("Compare exams"));
  await u.click(await screen.findByText(/Final · 2027/));
  await u.click(screen.getByText(/Middle · 2027/));
  expect(screen.queryByText(/Draft/)).toBeNull();
  await u.selectOptions(screen.getByLabelText("Learner trends"), "0");
  await u.click(screen.getByText("Run comparison"));
  expect(client.get.mock.calls.at(-1)[1].params.get("learner_id")).toBe("0");
  await screen.findByText("Not in roster");
  expect(client.get.mock.calls.at(-1)[1].params.getAll("compare_id")).toEqual(["c", "b"]);
  expect(screen.getAllByText(/\+5 pp/)).toHaveLength(2);
  await u.selectOptions(screen.getByLabelText("Compare scores"), "SCI");
  expect(screen.getAllByText(/\+10 pp/)).toHaveLength(2);
});
it("checks every class page and rejects mixed result versions", async () => {
  const all = Array.from({ length: 101 }, (_, i) => ({ ...learners[0], learner_id: String(i) }));
  const api = analyticsFor({ ...result, snapshot: { ...result.snapshot, learners: all } }, false);
  for (const version of [2, 3]) {
    client.get.mockImplementation(async (_, { params: { page } }) =>
      respond(
        {
          class_id: "c",
          result: { ...descriptor, version: page === 1 ? 2 : version },
          summary: { learner_count: 101 },
          learners: all.slice((page - 1) * 100, page * 100),
        },
        { page, total: 101, total_pages: 2 },
      ),
    );
    if (version === 2) expect((await api.sheet("c")).learners).toHaveLength(101);
    else await expect(api.sheet("c")).rejects.toThrow(/changed/);
  }
});
it.each(["teacher", "learner", "parent", "guardian"])("denies %s before fetching", (role) => {
  mount(role);
  expect(screen.queryByText("Performance analytics")).toBeNull();
  expect(client.get).not.toHaveBeenCalled();
});
