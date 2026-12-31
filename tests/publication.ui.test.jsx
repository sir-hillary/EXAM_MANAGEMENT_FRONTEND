import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import Publication from "../src/features/results/division/Publication";
import GuardianReports from "../src/features/results/GuardianReports";
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
function mount(role, element) {
  useAuth.mockReturnValue({ role, user: { id: "account" } });
  render(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);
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
const admin = <Publication scope={["test"]} exam="exam" title="Opener" version={2} />;
function review(status, revision) {
  const event = { status, id: "event", revision, version: 2, actor_id: "admin", occurred_at: "2027-01-01" };
  return {
    data: {
      data: {
        current_version: 2,
        status,
        revision,
        history: revision ? [event] : [],
        latest_event: revision ? event : null,
      },
    },
  };
}
it("confirms each step with the reviewed revision and requires a withdrawal reason", async () => {
  let revision = 0;
  client.get.mockImplementation(async () =>
    review(["DRAFT", "SUBMITTED", "APPROVED", "PUBLISHED", "REOPENED"][revision], revision),
  );
  client.post.mockImplementation(async () => ({ data: { data: { revision: ++revision } } }));
  const u = mount("admin", admin);
  for (const [label, action] of [
    ["Submit for approval", "submit"],
    ["Approve reports", "approve"],
    ["Publish reports", "publish"],
    ["Reopen review", "reopen"],
  ]) {
    const button = await screen.findByRole("button", { name: label });
    await waitFor(() => expect(button.disabled).toBe(false));
    await u.click(button);
    const confirm = screen.getByText("Confirm " + action);
    const expected_revision = revision;
    if (action === "reopen") {
      expect(confirm.disabled).toBe(true);
      await u.type(screen.getByLabelText("Reason for reopening"), " Correction ");
    }
    await u.click(confirm);
    await waitFor(() =>
      expect(client.post).toHaveBeenLastCalledWith("/results/division/exam/publication", {
        version: 2,
        expected_revision,
        action,
        ...(action === "reopen" ? { reason: "Correction" } : {}),
      }),
    );
  }
  await screen.findByText("Reopened · Revision 4");
  await u.click(screen.getByText("Approval history"));
  expect(screen.getByText(/Reopened · Result v2/)).toBeTruthy();
});
it("refreshes a term conflict without automatically replaying a publication", async () => {
  client.get.mockResolvedValueOnce(review("APPROVED", 2)).mockResolvedValue(review("PUBLISHED", 3));
  client.post.mockRejectedValue({ message: "Review changed", status: 409 });
  const u = mount("SCHOOL_ADMIN", <Publication scope={["term"]} division="d" term="t" version={2} />);
  await u.click(await screen.findByText("Publish reports"));
  await u.click(screen.getByText("Confirm publish"));
  await screen.findByText(/Review changed/);
  expect(client.post).toHaveBeenCalledTimes(1);
  expect(client.post).toHaveBeenCalledWith("/results/term/d/t/publication", {
    version: 2,
    action: "publish",
    expected_revision: 2,
  });
  expect(screen.queryByText("Publish reports")).toBeNull();
});
it("blocks approvals when the displayed version is stale", async () => {
  client.get.mockResolvedValue(review("SUBMITTED", 1));
  mount("admin", <Publication scope={["test"]} exam="exam" version={1} />);
  await screen.findByText(/Refresh results/);
  expect(screen.queryByText("Approve reports")).toBeNull();
});
it.each(["parent", "learner", "teacher"])("denies %s approval controls", (role) => {
  mount(role, admin);
  expect(client.get).not.toHaveBeenCalled();
});
it.each(["admin", "learner", "teacher"])("does not query guardian reports for %s", (role) => {
  mount(role, <GuardianReports />);
  expect(screen.queryByText("Published report cards")).toBeNull();
  expect(client.get).not.toHaveBeenCalled();
});
const root = "/results/guardian/learners";
const roster = {
  data: {
    data: [
      { learner_id: "a", first_name: "Alice" },
      { learner_id: "b", first_name: "Betty" },
    ],
  },
};
const reports = {
  data: {
    data: [{ publication_id: "pub", title: "Final", kind: "TERM", published_at: "2027-01-01" }],
    meta: { has_more: false },
  },
};
const report = {
  data: {
    data: {
      current: true,
      publication_id: "pub",
      title: "Final",
      version: 2,
      branding: { signatories: [] },
      exams: [],
      calculated_at: "2027-01-01",
      cards: [{ learner_id: "b", first_name: "Betty", total_marks: 75, mean_percentage: 75, subjects: [] }],
    },
  },
};
it("handles empty pages, verified learner switches and single-card printing", async () => {
  client.get
    .mockResolvedValueOnce(roster)
    .mockResolvedValueOnce({ data: { data: [], meta: { has_more: true } } })
    .mockResolvedValueOnce(reports)
    .mockResolvedValueOnce(reports)
    .mockResolvedValueOnce(report);
  const u = mount("parent", <GuardianReports initial="a" />);
  await u.click(screen.getByText("Published report cards"));
  await u.click(await screen.findByText("Next reports"));
  await screen.findByText("Final");
  await u.selectOptions(screen.getByLabelText("Report learner"), "b");
  await u.click(await screen.findByText("View report"));
  const doc = (await screen.findByTitle("A4 report preview")).contentDocument;
  expect(doc.body.textContent).toContain("Published report");
  expect(doc.body.textContent).not.toContain("Internal review");
  expect(client.get).toHaveBeenLastCalledWith(root + "/b/reports/pub", expect.anything());
  expect(screen.queryByText("Print selection")).toBeNull();
});
it("fails closed on an unrelated card or revoked access", async () => {
  client.get
    .mockResolvedValueOnce(roster)
    .mockResolvedValueOnce(reports)
    .mockResolvedValueOnce(report)
    .mockRejectedValue({ message: "Access denied", status: 403 });
  const u = mount("parent", <GuardianReports initial="a" />);
  await u.click(screen.getByText("Published report cards"));
  await u.click(await screen.findByText("View report"));
  await screen.findByText(/Published report unavailable/);
  await u.click(screen.getByText("Retry"));
  await screen.findByText(/Access denied/);
  expect(screen.queryByTitle("A4 report preview")).toBeNull();
});
