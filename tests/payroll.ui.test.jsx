import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import Payroll from "../src/features/payroll/Payroll";
import { navigationFor } from "../src/components/layout/navigation";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));

import { kes, minor, today } from "../src/features/payroll/model";
const settings = { revision: 2, statutory_enabled: false, statutory_rules: [], welfare: null };
const month = today().slice(0, 7);
const totals = { gross: 150000, deductions: 10000, net: 140000, statutory: 0, welfare: 10000 };
const snapshot = {
  staff_id: "s",
  staff_name: "Test Teacher",
  staff_code: "HR1",
  contracts: [],
  issues: [],
  pay: { basic: 150000, totals, allowances: [], statutory: [], other_deductions: [] },
};
const preview = {
  month,
  settings,
  slips: [snapshot],
  issues: [],
  valid: true,
  preview_hash: "a".repeat(64),
  totals,
};
const slip = { id: "sl", snapshot, month, payment_status: "UNPAID" };
const wrap = (data) => ({ data: { data } });
const lists = {
  "/hr/staff": [{ id: "s", first_name: "Test", last_name: "Teacher", staff_code: "HR1" }],
  "/hr/departments": [
    { id: "d", name: "Staff welfare", is_active: true },
    { id: "inactive", name: "Archived", is_active: false },
  ],
  "/teaching/teachers": [
    { id: "t", first_name: "Alice", last_name: "Test", is_active: true },
    { id: "f", first_name: "Former", last_name: "Head", is_active: false },
  ],
  "/payroll/staff/s/salaries": [],
  "/payroll/runs": [{ month, totals, id: "r" }],
  "/payroll/runs/r/payslips": [slip],
  "/payroll/staff/s/payslips": [slip],
};
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  client.get.mockImplementation(async (path) => {
    const data = lists[path];
    if (data) return { data: { data, meta: { total: data.length, page: 1, total_pages: 1 } } };
    const item = {
      "/payroll/settings": settings,
      "/payroll/reports": {
        totals: { ...totals, payslips: 1, paid: "0", outstanding: "140000" },
        statutory: [],
        welfare: [],
      },
      "/payroll/runs/r": { month, totals },
      "/payroll/payslips/sl": slip,
    }[path];
    if (!item) throw Error(path);
    return wrap(item);
  });
  client.put.mockResolvedValue(wrap({}));
  client.post.mockImplementation(async (path) => wrap(path.endsWith("preview") ? preview : { id: "r" }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(role = "admin") {
  useAuth.mockReturnValue({ role, user: { id: "a" } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Payroll />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const tab = (user, name) => user.click(screen.getByRole("tab", { name }));
it.each(["teacher", "learner", "parent", "guardian"])("does not load payroll for %s", (role) => {
  mount(role);
  expect(
    navigationFor(role)
      .flatMap((s) => s.items)
      .some((item) => item.to === "/payroll"),
  ).toBe(false);
  expect(client.get).not.toHaveBeenCalled();
});
it("displays exact report amounts and rejects rounding of inputs", async () => {
  mount("SCHOOL_ADMIN");
  await screen.findByText("Finalized payroll · 1 payslips");
  expect(kes("900719925474099312")).toBe("KES 9,007,199,254,740,993.12");
  expect(minor("10.01")).toBe(1001);
  expect(() => minor("10.001")).toThrow();
});
it("assigns an active welfare team independently of statutory deductions", async () => {
  const u = mount();
  await tab(u, "Settings");
  await u.click(await screen.findByText("Edit settings"));
  await u.click(screen.getByLabelText("Enable school welfare"));
  await u.selectOptions(await screen.findByLabelText("Welfare department"), "d");
  await u.selectOptions(await screen.findByLabelText("Welfare head"), "t");
  expect(screen.queryByText("Archived")).toBeNull();
  expect(screen.queryByText(/Former Head/)).toBeNull();
  await u.type(screen.getByLabelText("Amount (KES)"), "500");
  await u.type(screen.getByLabelText("Reason"), "Review");
  await u.click(screen.getByText("Save settings"));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith("/payroll/settings", {
      expected_revision: 2,
      reason: "Review",
      statutory_enabled: false,
      statutory_rules: [],
      welfare: { department_id: "d", head_teacher_id: "t", rule: { mode: "FIXED", amount: 50000 } },
    }),
  );
});
it("converts a statutory percentage into basis points and retains a stale draft", async () => {
  client.put.mockRejectedValueOnce({ status: 409, message: "Reload payroll settings" });
  const u = mount();
  await tab(u, "Settings");
  await u.click(await screen.findByText("Edit settings"));
  await u.click(screen.getByLabelText("Enable statutory deductions"));
  await u.click(screen.getByText("Add statutory rule"));
  await u.type(screen.getByLabelText("Deduction code"), "levy");
  await u.selectOptions(screen.getByLabelText("Calculation"), "GROSS_BPS");
  await u.type(screen.getByLabelText("Rate (%)"), "1.25");
  await u.type(screen.getByLabelText("Reason"), "Update");
  await u.click(screen.getByText("Save settings"));
  await screen.findByText("Reload payroll settings");
  expect(client.put).toHaveBeenCalledWith(
    "/payroll/settings",
    expect.objectContaining({
      statutory_enabled: true,
      statutory_rules: [{ code: "LEVY", rule: { mode: "GROSS_BPS", bps: 125 } }],
    }),
  );
  expect(screen.getByLabelText("Rate (%)").value).toBe("1.25");
});
it("submits a salary with optional membership, allowance and explicit zero", async () => {
  const u = mount();
  await tab(u, "Salaries");
  await u.selectOptions(await screen.findByLabelText("Staff member"), "s");
  await u.click(await screen.findByText("New salary plan"));
  await u.type(screen.getByLabelText("Basic salary (KES)"), "35000.25");
  await u.click(screen.getByLabelText("Welfare member"));
  await u.click(screen.getByText("Add allowance"));
  await u.type(screen.getByLabelText("Item name"), "Travel");
  await u.type(screen.getByLabelText("Amount (KES)"), "1000");
  await u.click(screen.getByText("Add manual statutory amount"));
  await u.type(screen.getByLabelText("Statutory code"), "TAX");
  await u.type(screen.getAllByLabelText("Amount (KES)")[1], "0");
  await u.type(screen.getByLabelText("Reason"), "New");
  await u.click(screen.getByText("Save salary"));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith("/payroll/staff/s/salary", {
      basic: 3500025,
      reason: "New",
      effective_month: month,
      expected_revision: 0,
      welfare_member: true,
      recurring: false,
      allowances: [{ name: "Travel", amount: 100000 }],
      deductions: [],
      statutory_amounts: [{ code: "TAX", amount: 0 }],
    }),
  );
});
it("blocks a preview containing unresolved payroll issues", async () => {
  client.post.mockResolvedValueOnce(
    wrap({ ...preview, valid: false, slips: [{ ...snapshot, pay: null, issues: ["Missing salary plan"] }] }),
  );
  const u = mount();
  await tab(u, "Run payroll");
  await u.click(screen.getByText("Preview payroll"));
  await screen.findByText("Missing salary plan");
  expect(screen.getByText("Finalize payroll").disabled).toBe(true);
});
it("requires confirmation and posts the displayed preview hash only with month and reason", async () => {
  const u = mount();
  await tab(u, "Run payroll");
  await u.click(screen.getByText("Preview payroll"));
  await u.click(await screen.findByText("Finalize payroll"));
  await u.type(screen.getByLabelText("Reason"), "Checked");
  await u.click(screen.getByText("Confirm finalization"));
  expect(client.post).toHaveBeenCalledTimes(1);
  await u.click(screen.getByLabelText(/I reviewed/));
  await u.click(screen.getByText("Confirm finalization"));
  await screen.findByText(/Finalized ·/);
  expect(client.post).toHaveBeenCalledWith("/payroll/runs", {
    preview_hash: preview.preview_hash,
    month,
    reason: "Checked",
  });
});
it("records a verified payment against the saved slip", async () => {
  const u = mount();
  await tab(u, "Payslips");
  await u.selectOptions(await screen.findByLabelText("Staff member"), "s");
  await u.click(await screen.findByText(/· Test Teacher/));
  await u.click(await screen.findByText("Record payment"));
  await u.type(screen.getByLabelText("Payment reference"), "REF123");
  await u.click(screen.getByLabelText("I verified the full payment"));
  await u.click(screen.getByText("Confirm payment record"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/payroll/payslips/sl/payment", {
      reference: "REF123",
      paid_on: today(),
    }),
  );
});

it("invalidates the preview after a stale payroll conflict", async () => {
  client.post
    .mockResolvedValueOnce(wrap(preview))
    .mockRejectedValueOnce({ status: 409, message: "Payroll changed. Preview again" });
  const u = mount();
  await tab(u, "Run payroll");
  await u.click(screen.getByText("Preview payroll"));
  await u.click(await screen.findByText("Finalize payroll"));
  await u.type(screen.getByLabelText("Reason"), "Review");
  await u.click(screen.getByLabelText(/I reviewed/));
  await u.click(screen.getByText("Confirm finalization"));
  await screen.findByText("Payroll changed. Preview again");
  await u.click(screen.getByText("Close and reload before retrying"));
  expect(screen.queryByText("Finalize payroll")).toBeNull();
  expect(client.post).toHaveBeenCalledTimes(2);
});

it("edits a loaded salary with its exact revision and without server-only fields", async () => {
  const original = client.get.getMockImplementation();
  const plan = {
    id: "plan",
    revision: 7,
    effective_month: "2025-02",
    basic: 10001,
    recurring: true,
    welfare_member: false,
    allowances: [],
    deductions: [{ name: "Advance", amount: 100 }],
    statutory_amounts: [],
  };
  client.get.mockImplementation((path, args) =>
    path.endsWith("/salaries")
      ? Promise.resolve({ data: { data: [plan], meta: { page: 1, total_pages: 1, total: 1 } } })
      : original(path, args),
  );
  const u = mount();
  await tab(u, "Salaries");
  await u.selectOptions(await screen.findByLabelText("Staff member"), "s");
  await u.click(await screen.findByText("Edit salary plan"));
  expect(screen.getByLabelText("Basic salary (KES)").value).toBe("100.01");
  await u.type(screen.getByLabelText("Reason"), "Review");
  await u.click(screen.getByText("Save salary"));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith("/payroll/staff/s/salary", {
      effective_month: "2025-02",
      basic: 10001,
      recurring: true,
      welfare_member: false,
      allowances: [],
      deductions: [{ name: "Advance", amount: 100 }],
      statutory_amounts: [],
      expected_revision: 7,
      reason: "Review",
    }),
  );
});

it("hides payment controls on settled payslips", async () => {
  const original = client.get.getMockImplementation();
  client.get.mockImplementation((path, args) =>
    path.endsWith("/payslips/sl")
      ? Promise.resolve(wrap({ ...slip, payment_status: "PAID", reference: "REF1", paid_on: "2025-02-28" }))
      : original(path, args),
  );
  const u = mount();
  await tab(u, "Payslips");
  await u.selectOptions(await screen.findByLabelText("Staff member"), "s");
  await u.click(await screen.findByText(/· Test Teacher/));
  await screen.findByText(/REF1/);
  expect(screen.getByText("Print payslip")).toBeTruthy();
  expect(screen.queryByText("Record payment")).toBeNull();
});
