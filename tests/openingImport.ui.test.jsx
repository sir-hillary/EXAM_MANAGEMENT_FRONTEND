import { it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import Finance from "../src/features/school/Finance";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const data = (value) => ({ data: { data: value } });
const totals = { row_count: 1, total_debits: 125050, total_credits: 0 };
const report = {
  reference: "JAN",
  cutover_date: "2024-01-01",
  valid: true,
  invalid_count: 0,
  preview_hash: "a".repeat(64),
  totals,
  rows: [
    {
      row: 2,
      learner_name: "Asha Test",
      admission_number: "0007",
      is_active: false,
      school_invoice_count: 1,
      school_outstanding: "100",
      balance_type: "DEBIT",
      amount: 125050,
      source_period: "T1",
      source_reference: "R1",
      error: null,
    },
  ],
};
const click = (text) => fireEvent.click(screen.getByText(text));
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function mount(role = "SCHOOL_ADMIN") {
  useAuth.mockReturnValue({
    role,
    user: { id: "operator" },
    access: role === "staff" ? { grants: [{ permissions: ["finance.read", "finance.collect"] }] } : undefined,
  });
  client.get.mockImplementation(async (url) =>
    url.includes("/batches?")
      ? data({ items: [{ ...report, ...totals, batch_id: "saved", created_at: "2024-01-01" }] })
      : new Promise(() => {}),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Finance />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function upload(result = report) {
  mount();
  click("Opening balances");
  fill("Batch reference", "JAN");
  fill("Cutover date", "2024-01-01");
  fill("Source description", "Prior term");
  fireEvent.change(screen.getByLabelText("Balance file"), {
    target: { files: [new File(["sheet"], "ledger.xlsx")] },
  });
  client.post.mockResolvedValueOnce(data(result));
  fireEvent.submit(screen.getByLabelText("Balance file").form);
}
async function authorize() {
  const post = await screen.findByText("Post opening balances");
  fill("Register rows", "1");
  fill("Register credits (KES)", "0");
  fill("Register debits (KES)", "1250.501");
  expect(post.disabled).toBe(true);
  fill("Register debits (KES)", "1250.50");
  click(/I verified/);
  click(/I authorize/);
  expect(post.disabled).toBe(false);
  fireEvent.click(post);
}
it("posts exactly the reviewed workbook after matching independent control totals", async () => {
  upload();
  client.post.mockResolvedValueOnce(data({ ...report, batch_id: "saved" }));
  await authorize();
  await screen.findByText("Opening balances posted");
  expect(client.post).toHaveBeenCalledTimes(2);
  expect(client.post).toHaveBeenLastCalledWith("/school/finance/opening-balances/commit", {
    reference: "JAN",
    currency: "KES",
    cutover_date: "2024-01-01",
    source_description: "Prior term",
    format: "xlsx",
    content: btoa("sheet"),
    preview_hash: report.preview_hash,
    expected_totals: totals,
    reconciled: true,
    confirm: true,
  });
});
it("isolates problems, allows review of inactive matches and blocks the entire invalid batch", async () => {
  upload({
    ...report,
    valid: false,
    invalid_count: 1,
    preview_hash: null,
    rows: [...report.rows, { row: 3, error: "INVALID_FIELDS", invalid_fields: ["amount_kes"] }],
  });
  await screen.findByText(/amount_kes/);
  expect(screen.queryByText(/Asha Test/)).toBeNull();
  click("Inactive");
  expect(screen.getByText(/Asha Test/)).toBeTruthy();
  expect(screen.queryByText("Post opening balances")).toBeNull();
});
it.each([409, 503])(
  "discards approval on %i and allows a reference check without reposting",
  async (status) => {
    upload();
    client.post.mockRejectedValueOnce({ status });
    await authorize();
    await screen.findByRole("alert");
    expect(screen.queryByText("Post opening balances")).toBeNull();
    click("Check batch reference");
    await screen.findByText(/Already posted/);
    expect(client.get).toHaveBeenCalledWith("/school/finance/opening-balances/batches?reference=JAN");
    expect(client.post).toHaveBeenCalledTimes(2);
  },
);
it.each(["teacher", "staff", "parent"])("hides the import from %s", (role) => {
  mount(role);
  expect(screen.queryByText("Opening balances")).toBeNull();
});

it("does not subtract opening debt from invoice settlement progress", async () => {
  const { default: FeeBreakdown } = await import("../src/features/school/FeeBreakdown");
  render(
    <FeeBreakdown
      totals={{
        billed: "10000",
        payments: "5000",
        invoice_outstanding: "5000",
        outstanding: "25000",
        opening_due: "20000",
        available_credit: "700",
        arrears: "20000",
      }}
    />,
  );
  expect(screen.getByText(/50% settled/)).toBeTruthy();
  expect(screen.getByText(/Opening debt included KES 200.00/)).toBeTruthy();
});
