import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import ProtectedRoute from "../src/components/ProtectedRoute";
import { GUARDIAN } from "../src/components/layout/navigation";
import Attendance from "../src/features/attendance/Attendance";
import FamilyHome from "../src/features/family/FamilyHome";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn() } }));

const fees = {
  school_due: "10000",
  exam_due: "500",
  opening_debt: "0",
  available_credit: "2000",
  outstanding: "10500",
};
const one = {
  learner_id: "one",
  first_name: "Amani",
  last_name: "Test",
  admission_number: "001",
  grade_name: "Grade 5",
  class_name: null,
  can_view_fees: true,
  fees,
  latest_attendance: { date: "2027-01-05", status: "PRESENT" },
};
const two = {
  ...one,
  learner_id: "two",
  first_name: "Zuri",
  admission_number: "002",
  can_view_fees: false,
  fees: null,
  latest_attendance: null,
};
const response = (data) => ({ data: { data } });
function mount(role = "parent") {
  useAuth.mockReturnValue({ isAuthenticated: true, user: { id: "guardian" }, role, roles: [role] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/family"]}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={GUARDIAN} />}>
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/family" element={<FamilyHome />} />
          </Route>
          <Route path="/unauthorized" element={<p>Denied</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
let children, deny;
beforeEach(() => {
  children = [one, two];
  deny = false;
  HTMLDialogElement.prototype.showModal = vi.fn(function () {
    this.open = true;
  });
  client.get.mockImplementation(async (url, { params } = {}) => {
    if (url === "/identity/guardians/me/learners") {
      return {data:{data:children.map(c=>({...c,id:c.learner_id})),meta:{total_pages:1}}};
    }
    if (url === "/attendance/learners/two") {
      const mark = {learner_id:"two", register_status:"SUBMITTED",status:"PRESENT",reason:"Staff only",attendance_date:"2027-01-04"};
      return {data:{data:[mark,{...mark,register_status:"REOPENED",status:"ABSENT"},
        {...mark,register_status:"DRAFT",status:"EXCUSED"},{...mark,learner_id:"one",status:"LATE"}]}};
    }
    if (url === "/family/dashboard") return response({ children, term: null });
    if (url === "/communications/notifications/unread-count") return response({ unread_count: 2 });
    if (url === "/family/learners/one/statement/print")
      return { data: "<!doctype html><html><body>Statement</body></html>" };
    if (url === "/family/learners/one/statement") {
      if (deny) throw { status: 403 };
      return response({
        child: one,
        summary: fees,
        opening: { balance_type: "CREDIT", cutover_date: "2027-01-01", amount: "3000", used_amount: "1000" },
        invoices: [
          {
            kind: "SCHOOL",
            amount: "15000",
            status: "PARTIAL",
            term_name: "First",
            academic_year: "2027",
            balance: "10000",
          },
        ],
        payments: [
          {
            source: "PAYMENT",
            method: params.page === 1 ? "BANK" : "CASH",
            amount: "500",
            verified_at: "2027-01-05T10:00:00Z",
            reversed_at: params.page === 1 ? "2027-01-06T06:00:00Z" : null,
          },
        ],
        pagination: { page: params.page, has_more: params.page === 1 },
      });
    }
    if (url === "/results/guardian/learners/two/reports")
      return { data: { data: [], meta: { has_more: false } } };
    throw Error(url);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
it("switches siblings without carrying financial details into a non-payer view", async () => {
  const u = mount();
  expect(await screen.findByText("Grade 5 · 001")).toBeTruthy();
  expect(screen.getByText("present")).toBeTruthy();
  expect(await screen.findByText("2 unread")).toBeTruthy();
  await u.click(screen.getByText("View statement"));
  expect(await screen.findByText("Payment history")).toBeTruthy();
  await u.click(screen.getByRole("button", { name: /Zuri/ }));
  expect(screen.getByText(/No submitted attendance/)).toBeTruthy();
  expect(screen.queryByText(/KES/)).toBeNull();
  expect(screen.queryByText("Fees")).toBeNull();
  await u.click(screen.getByText("Reports"));
  expect(await screen.findByText("No published report cards yet.")).toBeTruthy();
  expect(client.get.mock.calls.some(([url]) => url.includes("two/statement"))).toBe(false);
});
it("keeps unused credit separate, pages reversed payments and opens the complete printable statement", async () => {
  const u = mount();
  await u.click(await screen.findByText("Fees"));
  expect(await screen.findByText("KES 105.00")).toBeTruthy();
  expect(screen.getByText("KES 20.00")).toBeTruthy();
  expect(screen.getByText(/Reversed/)).toBeTruthy();
  await u.click(screen.getByText("Next"));
  expect(await screen.findByText(/CASH/)).toBeTruthy();
  expect(screen.queryByText(/Reversed/)).toBeNull();
  await u.click(screen.getByText("Print statement"));
  expect((await screen.findByTitle("Fee statement preview")).getAttribute("srcdoc")).toContain("Statement");
});
it("refreshes payer access after denial", async () => {
  const u = mount();
  const button = await screen.findByText("Fees");
  deny = true;
  children = [{ ...one, can_view_fees: false, fees: null }];
  await u.click(button);
  await waitFor(() => expect(screen.queryByText("Fees")).toBeNull());
  expect(screen.queryByText(/KES/)).toBeNull();
  expect(screen.getByText("Reports")).toBeTruthy();
});
it("recovers from interruption and shows admissions for an unlinked guardian", async () => {
  children = [];
  client.get.mockRejectedValueOnce(new Error("offline"));
  const u = mount();
  await u.click(await screen.findByText("Try again"));
  expect(await screen.findByText(/No verified children/)).toBeTruthy();
  expect(screen.getByText("Admissions & consent").getAttribute("href")).toBe("/students");
});
it.each(["learner", "teacher", "admin", "staff"])("does not load family data for %s", async (role) => {
  mount(role);
  expect(await screen.findByText("Denied")).toBeTruthy();
  expect(client.get).not.toHaveBeenCalled();
});

it("opens the selected sibling's submitted attendance without private notes", async () => {
  const u = mount();
  await u.click(await screen.findByRole("button", {name:/Zuri/}));
  await u.click(screen.getByText("Family attendance history"));
  expect(await screen.findByText("PRESENT")).toBeTruthy();
  expect(screen.getByLabelText("Linked learner").value).toBe("two");
  expect(screen.queryByText(/Staff only|ABSENT|EXCUSED|LATE|Reason/)).toBeNull();
  expect(client.get.mock.calls.some(([path])=>path==="/attendance/learners/one")).toBe(false);
});

it("does not silently switch to another child when the selected link expires", async () => {
  const u = mount();
  await u.click(await screen.findByRole("button", {name:/Zuri/}));
  children = [one];
  await u.click(screen.getByText("Family attendance history"));
  expect(await screen.findByText(/no longer linked/)).toBeTruthy();
  expect(client.get.mock.calls.some(([path])=>path.startsWith("/attendance/learners/"))).toBe(false);
});
