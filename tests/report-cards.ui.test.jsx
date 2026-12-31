import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import { loadReportCards } from "../src/api/reportCards.api";
import Performance from "../src/features/results/division/Performance";
import ReportCards from "../src/features/results/division/ReportCards";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn() } }));
const classes = [{ class_id: "c", grade_level_id: "g", grade_name: "Grade 4", class_name: "East" }];
const makeCard = (_, i) => ({
  learner_id: String(i),
  first_name: "Test",
  last_name: "Learner" + i,
  admission_number: "A" + i,
  class_id: "c",
  grade_level_id: "g",
  class_rank: 1,
  grade_rank: 1,
  mean_percentage: 70,
  total_marks: 70,
  maximum_marks: 100,
  band: { code: "EE" },
  grade: "EE",
  subjects: [
    {
      code: "M",
      name: "Math",
      mode: "INDIVIDUAL",
      grade: "EE",
      band: { code: "EE" },
      percentage: 70,
      sources: [
        { paper_id: "p", subject_ids: ["math"], marks_obtained: 21, maximum_marks: 30, components: [] },
      ],
    },
  ],
});
const learners = Array.from({ length: 2 }, makeCard);
const result = {
  version: 1,
  current: true,
  examination_id: "ex",
  calculated_at: "2027-03-01",
  snapshot: {
    classes,
    learners,
    title: "Opener",
    level: "UPPER_PRIMARY",
    subjects: [{ name: "Math", code: "M", components: [{ subject_id: "math", subject_name: "Math" }] }],
  },
};
function response(cards, overrides = {}, page = 1, total = cards.length) {
  return {
    data: {
      data: {
        cards,
        branding: {
          school_name: "Test Academy",
          division_name: "Upper",
          heading: "Report",
          primary_color: "#134568",
          signatories: [],
        },
        class_id: "c",
        examination_id: "ex",
        title: "Opener",
        version: 1,
        current: true,
        exams: [],
        calculated_at: "2027-03-01",
        ...overrides,
      },
      meta: { page, total },
    },
  };
}
function mount(data = result, historical = false) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Performance result={data} historical={historical} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  useAuth.mockReturnValue({ role: "SCHOOL_ADMIN", user: { id: "admin" } });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("prints a whole class in an isolated document and switches preview without changing print scope", async () => {
  client.get.mockResolvedValue(response(learners));
  const u = mount();
  await u.click(screen.getByText("Class report cards"));
  const frame = await screen.findByTitle("A4 report preview");
  const doc = frame.contentDocument;
  expect(doc.querySelectorAll("article")).toHaveLength(2);
  expect(doc.querySelector("style").textContent).toContain("A4 portrait");
  expect(doc.querySelector(".selected").textContent).toContain("Test Academy");
  expect(doc.querySelector(".selected").textContent).toContain("21 / 30");
  expect(doc.querySelector(".selected").textContent).not.toContain("Points");
  await u.click(screen.getByText("Next"));
  expect(doc.querySelector(".selected").textContent).toContain("Learner1");
  frame.contentWindow.print = vi.fn();
  await u.click(screen.getByText("Print all 2 cards"));
  expect(frame.contentWindow.print).toHaveBeenCalledOnce();
  await u.click(screen.getByText("Close preview"));
  expect(screen.queryByTitle("A4 report preview")).toBeNull();
});
it("requests only the chosen learner from learner detail", async () => {
  client.get.mockResolvedValue(response([learners[0]]));
  const u = mount();
  await u.click(screen.getAllByText("Test Learner0")[0]);
  await u.click(screen.getByText("Preview report card"));
  await screen.findByText("Print card");
  expect(client.get).toHaveBeenCalledWith(
    "/results/division/ex/report-cards",
    expect.objectContaining({ params: { learner_id: "0", page: 1, limit: 50 } }),
  );
});
it("identifies historical term reports and includes weights and points", async () => {
  const term = {
    ...result,
    examination_id: null,
    snapshot: { ...result.snapshot, division_id: "d", term_id: "t" },
  };
  client.get.mockResolvedValue(
    response(
      learners.map((l) => ({ ...l, total_points: 8 })),
      {
        division_id: "d",
        term_id: "t",
        current: false,
        points_enabled: true,
        exams: [{ title: "Midterm", weight_percentage: 30 }],
      },
    ),
  );
  const u = mount(term, true);
  await u.click(screen.getByText("Class report cards"));
  const doc = (await screen.findByTitle("A4 report preview")).contentDocument;
  expect(doc.body.textContent).toContain("Historical result");
  expect(doc.body.textContent).toContain("Midterm 30%");
  expect(doc.body.textContent).toContain("Points");
  expect(client.get).toHaveBeenCalledWith(
    "/results/term/d/t/report-cards",
    expect.objectContaining({ params: { version: 1, class_id: "c", page: 1, limit: 50 } }),
  );
});
it("blocks stale results and retries without printing partial data", async () => {
  client.get.mockResolvedValueOnce(response(learners, { version: 2 })).mockResolvedValue(response(learners));
  const u = mount();
  await u.click(screen.getByText("Class report cards"));
  await screen.findByRole("alert");
  expect(screen.queryByTitle("A4 report preview")).toBeNull();
  await u.click(screen.getByText("Retry"));
  await screen.findByTitle("A4 report preview");
});
it("loads every class page and rejects inconsistent batches", async () => {
  const all = Array.from({ length: 51 }, makeCard);
  const large = { ...result, snapshot: { ...result.snapshot, learners: all } };
  for (const rev of ["1", "2"]) {
    client.get
      .mockResolvedValueOnce(response(all.slice(0, 50), { settings_revision: "1" }, 1, 51))
      .mockResolvedValueOnce(response(all.slice(50), { settings_revision: rev }, 2, 51));
    const request = loadReportCards(large, false, "c");
    if (rev === "1") expect((await request).cards).toHaveLength(51);
    else await expect(request).rejects.toThrow(/changed/);
  }
});
it.each(["teacher", "learner", "guardian"])("denies %s before fetching", (role) => {
  useAuth.mockReturnValue({ role });
  render(<ReportCards />);
  expect(client.get).not.toHaveBeenCalled();
});
