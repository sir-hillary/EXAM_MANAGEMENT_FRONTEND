import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import Accounting from "../src/features/accounting/Accounting";
import { navigationFor } from "../src/components/layout/navigation";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));
import { nairobiDate, requestFor } from "../src/features/accounting/model";
const root = "/accounting/";
const voucher = {
  id: "v",
  amount: 120050,
  created_by: "other",
  reference: "V-1",
  incurred_on: "2024-01-01",
  status: "PENDING",
  description: "Books",
  category_name: "Supplies",
  department_name: "Teaching",
  events: [],
};
const dept = { id: "d", name: "Teaching", is_active: true };
const budget = {
  id: "b",
  revision: 4,
  department_name: "Teaching",
  starts_on: "2024-01-01",
  ends_on: "2024-12-31",
  amount: "1000000",
  spent: "200000",
  reserved: "100000",
  available: "700000",
};
const report = {
  totals: {
    income: "200000",
    expenditure: "240000",
    received: "230000",
    fee_reversals: "30000",
    voucher_payments: "160000",
    voucher_reversals: "10000",
    payroll_paid: "90000",
    net_cash_flow: "-40000",
  },
  petty_cash: { opening: "0", funded: "100000", returned: "0", net_spent: "40000", closing: "60000" },
  expenses: [
    {
      department_id: "d",
      category_id: "c",
      category_name: "Supplies",
      department_name: "Teaching",
      method: "BANK",
      net: "150000",
    },
  ],
};
const wrap = (data) => ({ data: { data } });
function mount(overrides = {}, role = "admin") {
  useAuth.mockReturnValue({ role, user: { id: "admin" } });
  const resources = {
    reports: report,
    departments: [dept],
    categories: [
      { id: "c", name: "Supplies", is_active: true },
      { id: "x", name: "Archived", is_active: false },
    ],
    suppliers: [{ id: "s", name: "Books Ltd", revision: 2, is_active: true }],
    vouchers: [voucher],
    "vouchers/v": voucher,
    budgets: [budget],
    "petty-cash": { balance: "60000" },
    "petty-cash/events": [],
    events: [],
    history: [],
    ...overrides,
  };
  client.get.mockImplementation(async (path, { params }) => {
    const key = path === "/hr/departments" ? "departments" : path.slice(root.length);
    const data = resources[key];
    if (!data) throw new Error("Unknown resource " + path);
    if (!Array.isArray(data)) return wrap(data);
    return { data: { data, meta: { page: params.page, total_pages: 1, total: data.length } } };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Accounting />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  client.post.mockResolvedValue(wrap({ id: "v" }));
  client.patch.mockResolvedValue(wrap({}));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const tab = (u, name) => u.click(screen.getByRole("tab", { name }));
const type = (u, label, v) => u.type(screen.getByLabelText(label), v);
const click = async (u, label) => u.click(await screen.findByText(label));
async function detail(u) {
  await tab(u, "Vouchers");
  await click(u, "View voucher →");
}
it.each(["teacher", "learner", "guardian", "parent"])("keeps accounting private from %s", (role) => {
  mount({}, role);
  expect(
    navigationFor(role)
      .flatMap((g) => g.items)
      .some((i) => i.to === "/accounting"),
  ).toBe(false);
  expect(client.get).not.toHaveBeenCalled();
});
it("shows API cash totals including negative net, payroll and petty reconciliation", async () => {
  mount({}, "SCHOOL_ADMIN");
  await screen.findByText("KES -400.00");
  expect(screen.getByText("KES 900.00")).toBeTruthy();
  expect(screen.getByText("KES 600.00")).toBeTruthy();
  expect(screen.getByText("Teaching · Supplies · BANK")).toBeTruthy();
});
it("opens the pending queue and clears the filter", async () => {
  const u = mount();
  await click(u, "Pending vouchers · 1");
  await screen.findByText("View voucher →");
  expect(client.get).toHaveBeenCalledWith(root + "vouchers", {
    params: { status: "PENDING", page: 1, limit: 12 },
  });
  await click(u, "Clear");
  expect(screen.getByLabelText("Voucher status").value).toBe("");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith(root + "vouchers", { params: { page: 1, limit: 12 } }),
  );
});
it("submits a voucher without supplier or client status and converts KES exactly", async () => {
  const u = mount();
  await click(u, "New voucher");
  await u.selectOptions(await screen.findByLabelText("Department"), "d");
  await u.selectOptions(await screen.findByLabelText("Category"), "c");
  expect(screen.queryByText("Archived")).toBeNull();
  await type(u, "Reference", "REF-1");
  await type(u, "Amount (KES)", "1200.50");
  await type(u, "Description", "Books");
  await click(u, "Save record");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(root + "vouchers", {
      reference: "REF-1",
      amount: 120050,
      description: "Books",
      department_id: "d",
      category_id: "c",
      incurred_on: nairobiDate(),
    }),
  );
});
it("does not expose self approval", async () => {
  const u = mount({ "vouchers/v": { ...voucher, created_by: "admin" } });
  await detail(u);
  await screen.findByText(/Another administrator must review your/);
  expect(screen.queryByText("Approve")).toBeNull();
  expect(screen.queryByText("Reject")).toBeNull();
});
it("confirms a decision and prevents stale retries", async () => {
  const u = mount();
  client.post.mockRejectedValueOnce({ status: 409, message: "Insufficient department budget" });
  await detail(u);
  await click(u, "Approve");
  await type(u, "Reason", "Verified");
  await click(u, "Approve voucher ✓");
  expect(client.post).not.toHaveBeenCalled();
  await u.click(screen.getByRole("checkbox"));
  await click(u, "Approve voucher ✓");
  await screen.findByText("Insufficient department budget");
  expect(client.post).toHaveBeenCalledWith(root + "vouchers/v/decision", {
    status: "APPROVED",
    reason: "Verified",
  });
  expect(screen.queryByText("Approve voucher ✓")).toBeNull();
});
it.each(["payment", "reversal"])("lets the server derive the %s amount", async (action) => {
  const pay = action === "payment";
  const u = mount({
    "vouchers/v": {
      ...voucher,
      status: pay ? "APPROVED" : "PAID",
      events: pay
        ? []
        : [
            {
              id: "e",
              kind: "PAYMENT",
              amount: 120050,
              occurred_on: "2024-02-01",
              method: "BANK",
              reference: "OLD",
            },
          ],
    },
  });
  await detail(u);
  await click(u, pay ? "Record payment" : "Reverse payment");
  await type(u, "Reference", "TX1");
  await type(u, "Reason", "Checked");
  if (pay) await u.selectOptions(screen.getByLabelText("Payment method"), "PETTY_CASH");
  await u.click(screen.getByRole("checkbox"));
  await click(u, pay ? "Record payment ✓" : "Reverse payment ✓");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(root + "vouchers/v/" + action, {
      reference: "TX1",
      reason: "Checked",
      occurred_on: nairobiDate(),
      ...(pay ? { method: "PETTY_CASH" } : {}),
    }),
  );
});
it("shows budget commitments and submits a revision-protected budget edit", async () => {
  const u = mount();
  await tab(u, "Budgets");
  expect((await screen.findByRole("meter")).getAttribute("aria-valuenow")).toBe("30");
  await click(u, "Edit budget");
  const amt = screen.getByLabelText("Amount (KES)");
  await u.clear(amt);
  await u.type(amt, "12500");
  await type(u, "Reason", "Increase");
  await click(u, "Save record");
  await waitFor(() =>
    expect(client.patch).toHaveBeenCalledWith(root + "budgets/b", {
      amount: 1250000,
      reason: "Increase",
      expected_revision: 4,
    }),
  );
});
it("records petty cash as an internal transfer", async () => {
  const u = mount();
  await tab(u, "Petty cash");
  await click(u, "Fund petty cash");
  await type(u, "Reference", "FUND-2");
  await type(u, "Reason", "Float");
  await type(u, "Amount (KES)", "450");
  await u.click(screen.getByRole("checkbox"));
  await click(u, "Fund petty cash ✓");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(root + "petty-cash/transfers", {
      kind: "FUND",
      reference: "FUND-2",
      reason: "Float",
      amount: 45000,
      occurred_on: nairobiDate(),
    }),
  );
});
it("updates supplier availability with the loaded revision", async () => {
  const u = mount();
  await tab(u, "Directory");
  await click(u, "suppliers");
  await click(u, "Edit supplier");
  await u.selectOptions(screen.getByLabelText("Availability"), "false");
  await click(u, "Save record");
  await waitFor(() =>
    expect(client.patch).toHaveBeenCalledWith(root + "suppliers/s", {
      expected_revision: 2,
      name: "Books Ltd",
      email: null,
      phone: null,
      is_active: false,
    }),
  );
});
it("loads the audit trail for the selected voucher", async () => {
  const u = mount({
    history: [
      {
        id: "a",
        action: "EXPENSE_SUBMITTED",
        occurred_at: "2025-01-02T12:00:00Z",
        metadata: { amount: 120050 },
      },
    ],
  });
  await detail(u);
  await click(u, "View audit history");
  await screen.findByText("EXPENSE SUBMITTED");
  expect(client.get).toHaveBeenCalledWith(root + "history", {
    params: { entity_id: "v", page: 1, limit: 12 },
  });
});
it("rejects fractional cents and overflow before submission", () => {
  for (const amount of ["0.001", "-1", "0", "21474836.48"])
    expect(() => requestFor({ action: "vouchers" }, new Map([["amount", amount]]))).toThrow();
});

it("finds a payment by reference and follows it to the original voucher", async () => {
  const u = mount({
    events: [
      {
        id: "p",
        voucher_id: "v",
        reference: "BANK1",
        kind: "PAYMENT",
        method: "BANK",
        amount: 120050,
        occurred_on: "2024-01-02",
      },
    ],
  });
  await tab(u, "Transactions");
  await click(u, "Filters");
  await type(u, "Exact reference", "BANK1");
  await click(u, "Apply filters");
  await click(u, "View voucher");
  await screen.findByText("Voucher details");
  expect(client.get).toHaveBeenCalledWith(root + "events", {
    params: { page: 1, limit: 12, reference: "BANK1" },
  });
});
it("creates a department budget without a revision field", async () => {
  const u = mount();
  await tab(u, "Budgets");
  await click(u, "Add budget");
  await u.selectOptions(
    await within(screen.getByRole("dialog")).findByRole("combobox", { name: "Department" }),
    "d",
  );
  await type(u, "Starts on", "2025-01-01");
  await type(u, "Ends on", "2025-12-31");
  await type(u, "Amount (KES)", "90000");
  await type(u, "Reason", "Annual");
  await click(u, "Save record");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(root + "budgets", {
      department_id: "d",
      starts_on: "2025-01-01",
      ends_on: "2025-12-31",
      amount: 9000000,
      reason: "Annual",
    }),
  );
});
it("prevents re-submitting an ambiguous transfer", async () => {
  const u = mount();
  client.post.mockRejectedValueOnce({ message: "Network error" });
  await tab(u, "Petty cash");
  await click(u, "Return petty cash");
  await type(u, "Amount (KES)", "5");
  await type(u, "Reason", "Float");
  await type(u, "Reference", "RET");
  await u.click(screen.getByRole("checkbox"));
  await click(u, "Return petty cash ✓");
  await screen.findByText("Network error");
  expect(screen.queryByText("Return petty cash ✓")).toBeNull();
  expect(client.post).toHaveBeenCalledTimes(1);
});
