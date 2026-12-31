import { beforeEach, afterEach, it, vi, expect } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Incidents from "../src/features/incidents/Incidents";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";
import { attendanceApi } from "../src/api/attendance.api";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../src/api/attendance.api", () => ({
  attendanceApi: { listClasses: vi.fn(), listClassLearners: vi.fn() },
}));
const report = {
  id: "one",
  title: "Report",
  description: "Observed event",
  incident_date: "2026-02-03",
  responses: [],
  first_name: "Test",
  last_name: "Student",
  reported_by_account_id: "private-account",
};
function mount(role, status = "REPORTED") {
  useAuth.mockReturnValue({ role, user: { id: role } });
  const row = { ...report, status };
  client.get.mockImplementation(async (path) => ({
    data: { data: path === "/incidents" ? [row] : path.endsWith("/events") ? [] : row },
  }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Incidents />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  client.post.mockResolvedValue({ data: { data: {} } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("reports only the selected learner and incident fields", async () => {
  attendanceApi.listClasses.mockResolvedValue({ data: [{ id: "c", name: "Grade 7" }] });
  attendanceApi.listClassLearners.mockResolvedValue({
    data: [{ learner_id: "s", first_name: "Test", last_name: "Student" }],
  });
  const u = mount("teacher");
  await u.click(screen.getByText("Report incident"));
  await screen.findByRole("option", { name: /Grade 7/ });
  await u.selectOptions(screen.getByLabelText("Class"), "c");
  await screen.findByRole("option", { name: "Test Student" });
  await u.selectOptions(screen.getByLabelText("Learner"), "s");
  await u.type(screen.getByLabelText("Report title"), "Observation");
  await u.type(screen.getByLabelText("Description"), "Observed event");
  await u.click(screen.getByText("Submit report"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/incidents", {
      incident_date: expect.any(String),
      learner_id: "s",
      title: "Observation",
      description: "Observed event",
    }),
  );
});
it.each(["parent", "teacher", "learner"])("limits review controls for %s", async (role) => {
  const u = mount(role);
  await u.click(await screen.findByText("View report"));
  await screen.findByText("Observed event");
  expect(screen.queryByText("private-account")).toBeNull();
  expect(screen.queryByText("Start review")).toBeNull();
  expect(screen.queryByText("Event history")).toBeNull();
  if (role === "learner") {
    await u.type(screen.getByLabelText("Your response"), "My explanation");
    await u.click(screen.getByText("Submit response"));
    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith("/incidents/one/responses", {
        response_text: "My explanation",
      }),
    );
  } else expect(screen.queryByText("Submit response")).toBeNull();
});
it("locks responses after resolution", async () => {
  const u = mount("learner", "RESOLVED");
  await u.click(await screen.findByText("View report"));
  await screen.findByText("Observed event");
  expect(screen.queryByText("Submit response")).toBeNull();
});
it.each(["REPORTED", "UNDER_REVIEW"])("gates administrator actions for %s", async (status) => {
  const u = mount("admin", status);
  await u.click(await screen.findByText("View report"));
  await u.click(await screen.findByText("Event history"));
  await waitFor(() => expect(client.get).toHaveBeenCalledWith("/incidents/one/events"));
  if (status === "REPORTED") {
    expect(screen.queryByText("Resolve incident")).toBeNull();
    await u.click(screen.getByText("Start review"));
    await waitFor(() => expect(client.post).toHaveBeenCalledWith("/incidents/one/start-review", {}));
  } else {
    await u.selectOptions(screen.getByLabelText("Outcome"), "NO_ACTION");
    await u.type(screen.getByLabelText("Finding"), "Reviewed");
    await u.click(screen.getByText("Resolve incident"));
    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith("/incidents/one/resolve", {
        outcome: "NO_ACTION",
        finding_text: "Reviewed",
      }),
    );
  }
});
