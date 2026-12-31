import { it, vi, expect, afterEach, beforeAll } from "vitest";
import { cleanup, screen, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import OpeningLedger from "../src/features/school/OpeningLedger";
import OpeningBatches from "../src/features/school/OpeningBatches";

vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const data = (value) => ({ data: { data: value } });
const base = "/school/finance/opening-balances/";
const entry = {
  entry_id: "entry",
  balance_type: "DEBIT",
  amount: 3000,
  used_amount: 0,
  remaining: 3000,
  cutover_date: "2025-01-01",
};
const invoices = [
  { kind: "SCHOOL", id: "i", balance: 2050, term_name: "First" },
  { kind: "EXAM", balance: 4000, id: "x", term_name: "Exam only" },
];
const click = (t) => fireEvent.click(screen.getByText(t));
const input = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function mount(opening = entry, role = "admin") {
  useAuth.mockReturnValue({ role, user: { id: "admin" } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpeningLedger id="s" student={{ first_name: "Asha" }} statement={{ opening, invoices }} />
    </QueryClientProvider>,
  );
}
it("requires an attestation before recording a manual M-Pesa settlement", async () => {
  mount();
  click("Settle opening debt");
  input("Settlement method", "MPESA");
  input("Receipt reference", "abcd123456");
  input("Amount (KES)", "20.05");
  click("Review transaction");
  const save = await screen.findByText("Confirm change");
  fireEvent.click(save);
  expect(client.post).not.toHaveBeenCalled();
  click(/I verified/);
  client.post.mockResolvedValue(data({ id: "m" }));
  fireEvent.click(save);
  await screen.findByText(/Saved/);
  expect(client.post).toHaveBeenCalledExactlyOnceWith(base + "entry/settlements", {
    request_id: expect.any(String),
    amount: 2005,
    expected_remaining: 3000,
    method: "MPESA",
    receipt_reference: "ABCD123456",
    verified_on_statement: true,
  });
});
it("excludes exams, checks both limits and discards a stale allocation", async () => {
  mount({ ...entry, balance_type: "CREDIT" });
  click("Apply opening credit");
  expect(screen.queryByText(/Exam only/)).toBeNull();
  input("School invoice", "i");
  input("Amount (KES)", "21");
  click("Review transaction");
  await screen.findByText(/enough balance/);
  input("Amount (KES)", "20.50");
  click("Review transaction");
  client.post.mockRejectedValue({ status: 409, message: "Invoice changed" });
  fireEvent.click(await screen.findByText("Confirm change"));
  await screen.findByText(/Invoice changed/);
  expect(client.post).toHaveBeenCalledExactlyOnceWith(base + "entry/allocations", {
    request_id: expect.any(String),
    expected_balance: 2050,
    expected_remaining: 3000,
    invoice_id: "i",
    amount: 2050,
  });
  expect(screen.queryByText("Confirm change")).toBeNull();
});
it("commits only the verified replacement and requires a new preview after edits", async () => {
  mount();
  click("Replace balance");
  input("New batch reference", "FIX");
  input("Balance type", "ZERO");
  input("Source period", "T1");
  input("Source reference", "R1");
  input("Reason", "Rechecked");
  client.post
    .mockResolvedValueOnce(data({ valid: false, blockers: ["REFERENCE_IN_USE"] }))
    .mockResolvedValueOnce(data({ valid: true, signed_change: -3000, preview_hash: "approved" }))
    .mockResolvedValueOnce(data({ entry_id: "entry" }));
  click("Preview correction");
  await screen.findByText(/unused batch/);
  input("New batch reference", "FIX2");
  click("Preview correction");
  await screen.findByText(/Change in net debt/);
  click("Confirm change");
  await screen.findByText(/Saved/);
  expect(client.post).toHaveBeenLastCalledWith(base + "entry/corrections/commit", {
    action: "REPLACE",
    reason: "Rechecked",
    reference: "FIX2",
    replacement: { balance_type: "ZERO", amount: 0, source_period: "T1", source_reference: "R1" },
    confirm: true,
    preview_hash: "approved",
  });
});
it("blocks corrections until the active movement is reversed with a reason", async () => {
  const active = { ...entry, status: "ACTIVE", used_amount: 400, remaining: 2600, movement_count: 1 };
  mount(active);
  expect(screen.queryByText("Replace balance")).toBeNull();
  client.get.mockImplementation(async (url) =>
    url.includes("history")
      ? data({ items: [active], total: 1 })
      : data({
          entry: active,
          items: [{ id: "m", amount: 400, kind: "SETTLEMENT", receipt_reference: "BANK1" }],
        }),
  );
  click("Reconciliation history");
  fireEvent.click(await screen.findByText("Movements (1)"));
  fireEvent.click(await screen.findByText("Reverse movement"));
  input("Reason", "Incorrect deposit");
  click("Review transaction");
  client.post.mockResolvedValue(data({ movement_id: "m" }));
  fireEvent.click(await screen.findByText("Confirm change"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(base + "entry/movements/m/reverse", {
      reason: "Incorrect deposit",
    }),
  );
});
it("restores only a reversed chain end and never retries an uncertain commit", async () => {
  mount(null);
  client.get.mockResolvedValue(
    data({
      items: [
        { ...entry, status: "REVERSED" },
        { ...entry, entry_id: "old", status: "REPLACED", replaced_by_entry_id: "entry" },
      ],
      total: 2,
    }),
  );
  click("Reconciliation history");
  fireEvent.click(await screen.findByText("Restore balance"));
  input("New batch reference", "RETURN");
  input("Source period", "T2");
  input("Source reference", "R2");
  input("Amount (KES)", "8");
  input("Reason", "Reviewed");
  client.post
    .mockResolvedValueOnce(data({ valid: true, signed_change: 800, preview_hash: "h" }))
    .mockRejectedValueOnce({ status: 503 });
  click("Preview correction");
  fireEvent.click(await screen.findByText("Confirm change"));
  await screen.findByText(/Could not confirm/);
  expect(client.post).toHaveBeenCalledTimes(2);
  expect(client.post).toHaveBeenLastCalledWith(
    base + "entry/corrections/commit",
    expect.objectContaining({ action: "RESTORE", preview_hash: "h" }),
  );
});
it("keeps privileged controls out of delegated accounts", () => {
  mount(entry, "staff");
  expect(screen.queryByText("Reconciliation history")).toBeNull();
  expect(screen.queryByText("Settle opening debt")).toBeNull();
  expect(client.get).not.toHaveBeenCalled();
});
it("opens the permanent learner identity from batch detail", async () => {
  const open = vi.fn();
  useAuth.mockReturnValue({ role: "admin", user: { id: "a" } });
  client.get
    .mockResolvedValueOnce(
      data({
        total: 1,
        items: [{ batch_id: "b", reference: "JAN", total_debits: "3000", total_credits: "0" }],
      }),
    )
    .mockResolvedValueOnce(
      data({ entries: [{ ...entry, learner_name: "Asha", learner_id: "s", admission_number: "01" }] }),
    );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpeningBatches open={open} />
    </QueryClientProvider>,
  );
  click("Browse batches");
  fireEvent.click(await screen.findByText("View entries"));
  fireEvent.click(await screen.findByText(/Asha/));
  expect(open).toHaveBeenCalledWith("s");
});

it("discards the prior reversal approval when the operator edits the reason", async () => {
  mount();
  click("Reverse balance");
  input("Reason", "Old reason");
  client.post
    .mockResolvedValueOnce(data({ valid: true, preview_hash: "first", signed_change: -3000 }))
    .mockResolvedValueOnce(data({ valid: true, preview_hash: "second", signed_change: -3000 }))
    .mockResolvedValueOnce(data({ entry_id: "entry", replacement: null }));
  click("Preview correction");
  fireEvent.click(await screen.findByText("Edit details"));
  input("Reason", "Wrong register");
  click("Preview correction");
  fireEvent.click(await screen.findByText("Confirm change"));
  await screen.findByText(/Saved/);
  expect(client.post).toHaveBeenLastCalledWith(base + "entry/corrections/commit", {
    action: "REVERSE",
    reason: "Wrong register",
    confirm: true,
    preview_hash: "second",
  });
});
