import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import StaffHR from "../src/features/hr/StaffHR";
import { navigationFor } from "../src/components/layout/navigation";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));

const staff = { id: "s", first_name: "Jane", last_name: "Test", staff_code: "HR-1", teacher_id: "linked" };
const leave = {
  id: "l",
  staff_id: "s",
  status: "PENDING",
  leave_type: "ANNUAL",
  starts_on: "2027-01-01",
  ends_on: "2027-01-03",
};
const rows = {
  "/hr/staff": [staff],
  "/hr/departments": [{ id: "d", name: "Office", is_active: true }],
  "/teaching/teachers": [
    { id: "linked", first_name: "Already", last_name: "Linked" },
    { id: "t", first_name: "Alice", last_name: "Test", is_active: true },
  ],
  "/hr/attendance": [{ id: "a", staff_id: "s", work_date: "2027-01-04", status: "LATE" }],
  "/hr/employment": [
    { id: "job", staff_id: "s", job_title: "Clerk", department_id: "d", starts_on: "2027-01-01" },
  ],
};
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  client.get.mockImplementation(async (path, { params }) => {
    const data = path === "/hr/leave" ? (params.status === "APPROVED" ? [] : [leave]) : rows[path];
    return { data: { data, meta: { page: 1, total: data.length, total_pages: 1 } } };
  });
  client.post.mockResolvedValue({ data: { data: {} } });
  client.put.mockResolvedValue({ data: { data: {} } });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount(role = "admin") {
  useAuth.mockReturnValue({ role, user: { id: "user" } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StaffHR />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it.each(["teacher", "parent", "learner", "guardian"])("keeps HR hidden for %s", (role) => {
  mount(role);
  expect(
    navigationFor(role)
      .flatMap((g) => g.items)
      .some((i) => i.to === "/hr"),
  ).toBe(false);
  expect(client.get).not.toHaveBeenCalled();
});
it("links only an available teacher without submitting identity fields", async () => {
  const u = mount("SCHOOL_ADMIN");
  await u.click(await screen.findByText("Register staff"));
  await u.type(screen.getByLabelText("Staff code"), "HR-2");
  expect(await screen.findByRole("option", { name: /Alice/ })).toBeTruthy();
  expect(screen.queryByRole("option", { name: /Already/ })).toBeNull();
  await u.selectOptions(screen.getByLabelText("Teacher"), "t");
  await u.click(screen.getByText("Save record"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/hr/staff", {
      teacher_id: "t",
      staff_code: "HR-2",
      phone: null,
    }),
  );
});
it("registers non-teaching staff independently", async () => {
  const u = mount();
  await u.click(await screen.findByText("Register staff"));
  await u.selectOptions(screen.getByLabelText("Profile type"), "other");
  for (const [label, value] of [
    ["Staff code", "HR-3"],
    ["First name", "Sally"],
    ["Last name", "Test"],
  ])
    await u.type(screen.getByLabelText(label), value);
  await u.click(screen.getByText("Save record"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/hr/staff", {
      staff_code: "HR-3",
      first_name: "Sally",
      last_name: "Test",
      phone: null,
      email: null,
    }),
  );
});
it("filters employment history by staff identity", async () => {
  const u = mount();
  await u.click(await screen.findByText("Employment history"));
  await screen.findByText("Clerk · Office");
  expect(client.get).toHaveBeenCalledWith("/hr/employment", {
    params: { staff_id: "s", limit: 12, page: 1 },
  });
});
it("corrects an existing attendance mark for the original date", async () => {
  const u = mount();
  await u.click(await screen.findByText("Attendance"));
  await u.click(screen.getByText("Correct mark"));
  await u.selectOptions(screen.getByLabelText("Attendance status"), "PRESENT");
  await u.click(screen.getByText("Save record"));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith("/hr/staff/s/attendance", {
      work_date: "2027-01-04",
      status: "PRESENT",
    }),
  );
});
it("requires a decision reason and keeps rejected leave edits open", async () => {
  client.post.mockRejectedValueOnce({ message: "Attendance already exists" });
  const u = mount();
  await u.click(await screen.findByText("Pending leave"));
  await u.click(await screen.findByText("Approve"));
  await u.click(screen.getByText("Confirm decision"));
  expect(client.post).not.toHaveBeenCalled();
  await u.type(screen.getByLabelText("Reason"), "Reviewed");
  await u.click(screen.getByText("Confirm decision"));
  await screen.findByText("Attendance already exists");
  expect(client.post).toHaveBeenCalledWith("/hr/staff/s/leave/l/decision", {
    status: "APPROVED",
    reason: "Reviewed",
  });
  expect(screen.getByLabelText("Reason").value).toBe("Reviewed");
});
it("blocks editing until HR is available", async () => {
  client.get.mockRejectedValueOnce({ status: 500, message: "Unavailable" });
  const u = mount();
  await screen.findByRole("alert");
  expect(screen.queryByText("Register staff")).toBeNull();
  await u.click(screen.getByText("Retry HR"));
  await screen.findByText("Register staff");
});

it("sends an explicit boolean when a department becomes inactive", async () => {
  client.patch.mockResolvedValueOnce({ data: { data: {} } });
  const u = mount();
  await u.click(await screen.findByRole("tab", { name: "Departments" }));
  await u.click(screen.getByText("Edit department"));
  await u.selectOptions(screen.getByLabelText("Availability"), "false");
  await u.click(screen.getByText("Save record"));
  await waitFor(() =>
    expect(client.patch).toHaveBeenCalledWith("/hr/departments/d", { name: "Office", is_active: false }),
  );
});
it("requires a fixed contract end and posts employment for the selected staff member", async () => {
  const u = mount();
  await u.click(await screen.findByText("Employment history"));
  await u.click(await screen.findByText("Add employment"));
  await u.selectOptions(screen.getByLabelText("Department"), "d");
  await u.type(screen.getByLabelText("Job title"), "Assistant");
  await u.selectOptions(screen.getByLabelText("Contract type"), "FIXED_TERM");
  await u.type(screen.getByLabelText("Starts on"), "2027-02-01");
  await u.click(screen.getByText("Save record"));
  expect(client.post).not.toHaveBeenCalled();
  await u.type(screen.getByLabelText("Ends on"), "2027-03-01");
  await u.click(screen.getByText("Save record"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/hr/staff/s/employment", {
      department_id: "d",
      job_title: "Assistant",
      contract_type: "FIXED_TERM",
      starts_on: "2027-02-01",
      ends_on: "2027-03-01",
    }),
  );
});
