import { it, vi, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Finance from "../src/features/school/Finance";
import { money } from "../src/features/school/financeFormat";
import client from "../src/api/client";
vi.mock("../src/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "admin" } }) }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn() } }));
const student = {
  first_name: "June",
  last_name: "Test",
  admission_number: "ADM1",
  id: "s",
  status: "ACTIVE",
};
const charge = {
  id: "i",
  learner_id: "s",
  kind: "SCHOOL",
  amount: 20250,
  balance: 20250,
  term_name: "Term A",
  term_id: "t",
  academic_year: "2026",
  receipts: [],
  created_at: "2026-01-01",
  payments: 0,
  admission_credit: 0,
};
const scope = { kind: "SCHOOL", term_id: "t" };
const response = (data) => ({ data: { data } });
const click = (text) => fireEvent.click(screen.getByText(text));
const input = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  client.get.mockImplementation(async (url) => {
    if (url === "/academic/years") return response([{ id: "y", name: "2026" }]);
    if (url === "/academic/years/y/terms") return response([{ id: "t", name: "First" }]);
    if (url.includes("/mpesa?")) return response({ items: [request], total: 1, total_pages: 1 });
    if (url.endsWith("/mpesa/" + request.id)) return response(request);
    if (url.endsWith("/reminders/preview")) return response({ recipients: 2, learners: 3 });
    if (url.includes("/summary"))
      return response({
        totals: {
          billed: "20250",
          outstanding: "20250",
          payments: "0",
          arrears: "0",
          learners: 1,
          invoices: 1,
          open_invoices: 1,
        },
        by_kind: [],
      });
    if (url.includes("/invoices?"))
      return response({ items: [{ ...student, ...charge }], total: 1, total_pages: 1 });
    if (url.endsWith("/statement"))
      return response({
        totals: {
          billed: "40500",
          payments: "10000",
          admission_credit: "5000",
          discounts: "5000",
          scholarships: "250",
          outstanding: "20250",
          arrears: "0",
        },
        invoices: [charge],
        awards: [],
        receipts: [],
      });
    if (url.endsWith("/fees")) return response([charge]);
    if (url.endsWith("/students/s")) return response(student);
    if (url.includes("/collections"))
      return response({ totals: { net: "-100", received: "0", reversed: "100" }, daily: [] });
    if (url.includes("/transactions") || url.includes("/audit"))
      return response({ items: [], total: 0, total_pages: 0 });
    return response([]);
  });
  client.post.mockImplementation(async (url) =>
    response(
      url.endsWith("/preview")
        ? { scope, preview_hash: "digest", eligible: 1, skipped: 0, total: 20250, rows: [student] }
        : { created: 1, total: 20250, skipped: 0, batch_id: "batch1" },
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Finance />
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("opens the learner ledger and uses minor units and the displayed balance for an award", async () => {
  fireEvent.click(await screen.findByText("June Test ADM1"));
  await screen.findByText("Record payment");
  click("Discounts and scholarships");
  click("Add award");
  input("Award type", "SCHOLARSHIP");
  input("Reduction (KES)", "100.25");
  input("Award reason", "School bursary");
  click("Apply award");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/finance/invoices/i/awards", {
      kind: "SCHOLARSHIP",
      amount: 10025,
      expected_balance: 20250,
      reason: "School bursary",
    }),
  );
});
async function preview() {
  click("Bulk invoices");
  await screen.findByText("2026");
  input("Academic year", "y");
  await screen.findByText("First");
  input("Term", "t");
  click("Preview invoices");
  await screen.findByText("Issue eligible invoices");
}
it("requires confirmation and submits only the reviewed scope and digest", async () => {
  await preview();
  expect(client.post).toHaveBeenCalledWith("/school/finance/batches/preview", scope);
  window.confirm.mockReturnValueOnce(false);
  click("Issue eligible invoices");
  expect(client.post).toHaveBeenCalledTimes(1);
  click("Issue eligible invoices");
  await screen.findByText(/Batch batch1/);
  expect(client.post).toHaveBeenLastCalledWith("/school/finance/batches", { scope, preview_hash: "digest" });
});
it("discards a preview after changing scope", async () => {
  await preview();
  input("Category", "EXAM");
  expect(screen.queryByText("Issue eligible invoices")).toBeNull();
});
it("requires another preview after a failed commit", async () => {
  await preview();
  client.post.mockRejectedValueOnce(new Error("Preview changed"));
  click("Issue eligible invoices");
  await screen.findByText("Preview changed");
  expect(screen.queryByText("Issue eligible invoices")).toBeNull();
  expect(client.post).toHaveBeenCalledTimes(2);
});
it("keeps aggregate precision and displays negative collections", async () => {
  expect(money("9007199254740993")).toBe("KES 90,071,992,547,409.93");
  click("Collections");
  await screen.findByText("−KES 1.00");
  click("Receipts");
  input("Exact receipt reference", "A&B");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith(
      "/school/finance/transactions?receipt_reference=A%26B&page=1&limit=25",
    ),
  );
  click("Audit");
  await screen.findByText("No matching records.");
});

const request = {
  id: "a0000000-0000-4000-8000-000000000000",
  amount: 5000,
  created_at: "2026-01-01",
  status: "REVIEW",
  receipt: "A123456789",
  dispatch_confirmed: true,
  callback_code: 0,
};
it("reuses the prompt UUID after an uncertain response and sends whole KES as minor units", async () => {
  fireEvent.click(await screen.findByText("June Test ADM1"));
  fireEvent.click(await screen.findByText("Request M-Pesa payment"));
  input("Payer mobile number", "0712345678");
  input("Whole KES", "50");
  screen.getByText("Balance if posted KES 152.50");
  click("The payer agreed to receive this prompt.");
  client.post.mockRejectedValueOnce(new Error("Timeout")).mockResolvedValueOnce(response(request));
  click("Send prompt");
  fireEvent.click(await screen.findByText("Retry same request"));
  await screen.findByText(/Check the M-Pesa tab/);
  expect(client.post).toHaveBeenCalledTimes(2);
  expect(client.post.mock.calls[0]).toEqual(client.post.mock.calls[1]);
  expect(client.post).toHaveBeenCalledWith("/school/finance/invoices/i/mpesa", {
    amount: 5000,
    phone: "0712345678",
    request_id: expect.stringMatching(/^[a-f0-9-]{36}$/),
  });
});
it("requires a matching receipt before requesting reconciliation", async () => {
  click("M-Pesa");
  fireEvent.click(await screen.findByText(request.id));
  fireEvent.click(await screen.findByText("Reconcile payment"));
  input("Merchant statement receipt", "X123456789");
  click(/I matched the payer/);
  click("Verify and post payment");
  await screen.findByText("Receipt does not match the callback.");
  expect(client.post).not.toHaveBeenCalled();
  input("Merchant statement receipt", "a123456789");
  click("Verify and post payment");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/finance/mpesa/" + request.id + "/reconcile", {
      receipt_reference: request.receipt,
      verified_on_statement: true,
    }),
  );
});
it("closes a reviewed request only after checking with the provider", async () => {
  click("M-Pesa");
  fireEvent.click(await screen.findByText(request.id));
  fireEvent.click(await screen.findByText("Close request"));
  input("Closure reason", "Resolved separately");
  click("Confirm closure");
  expect(client.post).not.toHaveBeenCalled();
  click(/I checked with the provider/);
  click("Confirm closure");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/finance/mpesa/" + request.id + "/close", {
      reason: "Resolved separately",
      checked_with_provider: true,
    }),
  );
});
it("previews guardians separately from learners and confirms delivery", async () => {
  click("Reminders");
  await screen.findByText("2 eligible guardians");
  window.confirm.mockReturnValueOnce(false);
  click("Send reminders now");
  expect(client.post).not.toHaveBeenCalled();
  client.post.mockResolvedValueOnce(response({ recipients: 1, learners: 2 }));
  click("Send reminders now");
  await screen.findByText("Reminders sent · 1 · Students covered · 2");
  expect(client.post).toHaveBeenCalledWith("/school/finance/reminders/send", { confirm: true });
});

it("tracks a request through invoice history and returns to the same account without resending", async () => {
  fireEvent.click(await screen.findByText("June Test ADM1"));
  fireEvent.click(await screen.findByText("Request M-Pesa payment"));
  input("Payer mobile number", "0712345678");
  click("The payer agreed to receive this prompt.");
  client.post.mockResolvedValueOnce(response(request));
  click("Send prompt");
  fireEvent.click(await screen.findByText("Track request"));
  await screen.findByText(/Match the receipt and amount/);
  expect(screen.queryByText("Download receipt")).toBeNull();
  click("Back to history");
  await screen.findByText(request.id);
  expect(client.get.mock.calls.some(([url]) => url.endsWith("mpesa?page=1&limit=25&invoice_id=i"))).toBe(
    true,
  );
  click("Back to student account");
  await screen.findByText("June · Test · ADM1");
  expect(client.post).toHaveBeenCalledTimes(1);
});
it("keeps settlement totals visible while narrowing invoice cards", async () => {
  const original = client.get.getMockImplementation();
  client.get.mockImplementation((url) =>
    url.endsWith("/fees")
      ? response([charge, { ...charge, id: "paid", term_id: "b", term_name: "Term B", balance: 0 }])
      : original(url),
  );
  fireEvent.click(await screen.findByText("June Test ADM1"));
  await screen.findByText("50% settled including credits and awards");
  await screen.findByText("School fees · 2026 · Term B");
  input("Invoice term", "b");
  expect(screen.queryByText("Record payment")).toBeNull();
  click("Outstanding only");
  screen.getByText("No invoices match these filters.");
  screen.getByText("50% settled including credits and awards");
  input("Invoice term", "");
  screen.getByText("Record payment");
});
