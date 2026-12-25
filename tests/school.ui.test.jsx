import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import client from "../src/api/client.js";
import Students from "../src/features/school/Students";
import { cents, uploadDocument } from "../src/api/school.api.js";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client.js", () => ({
  default: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), post: vi.fn() },
}));
const plan = {
  id: "plan-01",
  grade: "Grade 7",
  term: "Term 1",
  grade_level_id: "g",
  term_id: "t",
  initial_fee: 30000,
  day_fee: 95000,
  boarding_fee: 120000,
  curriculum: "CBC",
  subject_ids: ["s"],
};
const student = {
  id: "l",
  first_name: "Jamie",
  last_name: "Sample",
  admission_number: "ADM-7",
  status: "ACTIVE",
};
const row = {
  id: "a",
  first_name: "Lee",
  last_name: "Sample",
  stage: "ACCEPTED",
  paid: 30000,
  plan_id: plan.id,
  date_of_birth: "2013-05-10",
  guardian_id: "g",
};
const single = { id: "c", name: "Grade 7", academic_year_id: "year", is_active: true, grade_level_id: "g" };
const result = (data) => ({ data: { data } });
let routes;
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  routes = {
    "/school/plans": [plan],
    "/academic/learners": [student],
    "/school/students": [student],
    "/school/students/l": { ...student, enrollments: [], guardians: [], documents: [], status_history: [] },
    "/school/admissions": [row],
    "/school/admissions/a": row,
    "/identity/guardians/g": { first_name: "Test", last_name: "Guardian" },
    "/academic/terms/t": { academic_year_id: "year" },
    "/academic/classes": [single, { ...single, id: "other", academic_year_id: "old" }],
  };
  client.get.mockImplementation(async (path) => {
    const key = path.split("?")[0];
    if (!(key in routes)) throw Error("Unexpected GET " + key);
    return result(routes[key]);
  });
  client.post.mockResolvedValue(result({ id: "ok" }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function show(role = "admin") {
  useAuth.mockReturnValue({ role, roles: [role], user: { id: role } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Students />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
const click = async (text) => fireEvent.click(await screen.findByText(text));
const select = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function review() {
  show();
  await click("Admissions");
  await click("Review");
}
it("reads the real detail envelope and enrolls a single class without a stream or guardian bypass", async () => {
  await review();
  await screen.findByText(/Class assigned automatically/);
  expect(screen.queryByLabelText(/Stream override/)).toBeNull();
  await click("Confirm enrollment");
  expect(client.post).not.toHaveBeenCalled();
  await click(/I verified/);
  await click("Confirm enrollment");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
      guardian_verified: true,
      balance: "SIZE",
    }),
  );
});
it("offers optional overrides only for matching classes and sends the chosen class", async () => {
  routes["/academic/classes"] = [
    single,
    { ...single, id: "w", name: "West" },
    { ...single, id: "x", name: "East", grade_level_id: "other" },
  ];
  await review();
  await screen.findByText("West");
  expect(screen.queryByText("East")).toBeNull();
  const override = screen.getByLabelText(/Stream override/);
  expect(override.required).toBe(false);
  select(/Stream override/, "w");
  await click(/I verified/);
  await click("Confirm enrollment");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
      guardian_verified: true,
      balance: "SIZE",
      class_id: "w",
    }),
  );
});
it("requires clearance and submits receipt amounts in minor units", async () => {
  routes["/school/admissions/a"] = { ...row, paid: 0 };
  await review();
  await click("Record payment");
  expect(screen.queryByText("Confirm enrollment")).toBeNull();
  select(/Receipt reference/, "TEST");
  select(/Amount \(KES\)/, "121.05");
  await click("Verify receipt");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/admissions/a/receipts", {
      receipt_reference: "TEST",
      amount: 12105,
    }),
  );
  expect(() => cents("2.001")).toThrow();
});
it("opens a historical learner and shows their admission number", async () => {
  show();
  await click("View record");
  await screen.findByText(/ADM-7 · Born/);
  await click("Enrollments");
  await screen.findByText("Enroll existing student");
});
it("keeps promotion exceptions through review and submits the preview hash", async () => {
  routes["/academic/classes/c/learners"] = [student];
  client.post.mockResolvedValueOnce(
    result({
      preview_hash: "abc",
      decisions: [{ learner_id: "l", name: "Jamie Sample", action: "GRADUATE" }],
    }),
  );
  show();
  await click("Promotions");
  await screen.findByLabelText(/Current class/);
  select(/Current class/, "c");
  await screen.findByText("Preview promotion");
  select(/Exception/, "GRADUATE");
  select("Reason", "Final grade");
  await click("Preview promotion");
  await click("Commit promotion");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(
      "/school/promotions/commit",
      expect.objectContaining({
        preview_hash: "abc",
        exceptions: [expect.objectContaining({ learner_id: "l", action: "GRADUATE", reason: "Final grade" })],
      }),
    ),
  );
});
it("requires explicit guardian consent and uses only guardian routes and plans", async () => {
  Object.assign(routes, {
    "/school/guardian/applications": [],
    "/school/guardian/relationships": [student],
    "/school/guardian/consent-notices": { notice_version: "1", purposes: { PHOTO: "Store a photo" } },
    "/school/guardian/consents": [],
  });
  show("parent");
  await click("Consent");
  await screen.findByText(/Jamie Sample ·/);
  select(/Child or application/, "l");
  const checkbox = screen.getByRole("checkbox");
  expect(checkbox.checked).toBe(false);
  await click("Give consent");
  expect(client.post).not.toHaveBeenCalled();
  fireEvent.click(checkbox);
  await click("Give consent");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/guardian/relationships/l/consents", {
      purpose: "PHOTO",
      agreed: true,
      notice_version: "1",
    }),
  );
  expect(
    client.get.mock.calls.every(
      ([url]) => url.startsWith("/school/guardian/") || url.startsWith("/school/plans"),
    ),
  ).toBe(true);
});
it("loads only the selected teacher roster and alert without fetching clinical data", async () => {
  routes["/scheduling/classes"] = [single];
  routes["/school/teacher/classes/c/students"] = [student];
  routes["/school/students/l/alert"] = { critical_alert: "Test alert" };
  show("teacher");
  await screen.findByText(/Grade 7/);
  select("Class", "c");
  await click("View critical alert");
  await screen.findByText("Test alert");
  expect(client.get.mock.calls.map(([url]) => url)).toEqual([
    "/scheduling/classes",
    "/school/teacher/classes/c/students",
    "/school/students/l/alert",
  ]);
});
it("keeps learners out of all student workspaces", () => {
  show("learner");
  expect(client.get).not.toHaveBeenCalled();
  expect(screen.queryByText("Student directory")).toBeNull();
});
it("sends only signed headers to storage and surfaces failed uploads", async () => {
  const file = { type: "image/jpeg", size: 2, arrayBuffer: async () => new Uint8Array([1, 2]).buffer };
  vi.stubGlobal("crypto", { subtle: { digest: async () => new Uint8Array(32).buffer } });
  const send = vi.fn().mockResolvedValue({ ok: false });
  vi.stubGlobal("fetch", send);
  client.post.mockResolvedValueOnce(
    result({
      headers: { "content-length": "2", "if-none-match": "*" },
      url: "https://example.s3.eu-west-1.amazonaws.com/object",
    }),
  );
  await expect(uploadDocument("l", "PHOTO", file)).rejects.toThrow(/Storage rejected/);
  const options = send.mock.calls[0][1];
  expect(options.credentials).toBe("omit");
  expect([...options.headers.keys()]).toEqual(["if-none-match"]);
});
it("keeps automatic allocation available when several streams are offered", async () => {
  routes["/academic/classes"] = [single, { ...single, id: "w", name: "West" }];
  client.post.mockResolvedValueOnce(
    result({
      admission_number: "ADM-123",
      enrollment: { class_name: "West", starts_on: "2027-01-05", invoice: { balance: 9000 } },
    }),
  );
  await review();
  await screen.findByText("West");
  select(/Automatic allocation/, "GENDER");
  await click(/I verified/);
  await click("Confirm enrollment");
  await screen.findByText("ADM-123");
  expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
    guardian_verified: true,
    balance: "GENDER",
  });
});
it("blocks enrollment when the selected grade has no active classes", async () => {
  routes["/academic/classes"] = [{ ...single, is_active: false }];
  await review();
  await screen.findByText(/No active class/);
  expect(screen.getByText("Confirm enrollment").disabled).toBe(true);
});
it("submits an online application without a guardian override or sensitive fields", async () => {
  routes["/school/guardian/applications"] = [];
  show("parent");
  await waitFor(() => expect(screen.getByText("New application").disabled).toBe(false));
  await click("New application");
  select("First name", "Lee");
  select("Last name", "Sample");
  select("Relationship to student", "Guardian");
  select("Birth date", "2013-05-10");
  select(/Gender/, "F");
  select(/Enrollment plan/, "plan-01");
  select(/Residence/, "DAY");
  await click("Submit application");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/guardian/applications", {
      first_name: "Lee",
      last_name: "Sample",
      relationship_type: "Guardian",
      date_of_birth: "2013-05-10",
      gender: "F",
      plan_id: "plan-01",
      residence: "DAY",
    }),
  );
});
it("uses paginated guardian search for front-office admission and avoids downloading all contacts", async () => {
  const original = client.get.getMockImplementation();
  client.get.mockImplementation(async (url, options) =>
    url === "/identity/guardians"
      ? {
          data: {
            data: [
              { id: "g", first_name: "Test", last_name: "Guardian", is_active: true, phone: "0700000000" },
            ],
            meta: { total_pages: 4 },
          },
        }
      : original(url, options),
  );
  show();
  await click("Admissions");
  await click("New application");
  await screen.findByText(/Test Guardian/);
  expect(client.get).toHaveBeenCalledWith("/identity/guardians", {
    params: { page: 1, limit: 20, search: "" },
  });
  select(/Search guardians/, "Test");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith("/identity/guardians", {
      params: { page: 1, limit: 20, search: "Test" },
    }),
  );
  await screen.findByText(/Test Guardian/);
  select(/^Guardian/, "g");
  select("First name", "Lee");
  select("Last name", "Sample");
  select("Relationship to student", "Guardian");
  select("Birth date", "2013-05-10");
  select(/Gender/, "F");
  select(/Enrollment plan/, "plan-01");
  select(/Residence/, "DAY");
  await click("Submit application");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(
      "/school/admissions",
      expect.objectContaining({ guardian_id: "g", plan_id: "plan-01" }),
    ),
  );
});
it("shows a backend rejection without closing the review or issuing another payment", async () => {
  routes["/school/admissions/a"] = { ...row, paid: 0 };
  client.post.mockRejectedValueOnce({ message: "Duplicate receipt", status: 409 });
  await review();
  await click("Record payment");
  select("Receipt reference", "R1");
  select("Amount (KES)", "250");
  await click("Verify receipt");
  await screen.findByText("Duplicate receipt");
  expect(screen.getByLabelText("Receipt reference").value).toBe("R1");
  expect(client.post).toHaveBeenCalledTimes(1);
});

it("records verified partial school payments and reverses a receipt with a reason", async () => {
  const invoice = {
    id: "inv",
    kind: "SCHOOL",
    amount: 100000,
    admission_credit: 20000,
    payments: 0,
    balance: 80000,
    receipts: [],
    created_at: "2026-12-01",
    status: "PARTIAL",
  };
  routes["/school/students/l/fees"] = [invoice];
  show();
  await click("View record");
  await click("Fees");
  await click("Record payment");
  select("Payment (KES)", "100.50");
  select(/Method/, "BANK");
  select("Receipt reference", "R1");
  await click(/I verified the receipt/);
  routes["/school/students/l/fees"] = [
    {
      ...invoice,
      payments: 10050,
      balance: 69950,
      receipts: [
        { id: "p", amount: 10050, method: "BANK", receipt_reference: "R1", verified_at: "2026-12-02" },
      ],
    },
  ];
  await click("Save verified payment");
  await click("Reverse receipt");
  expect(client.post).toHaveBeenCalledWith("/school/fees/inv/payments", {
    amount: 10050,
    receipt_reference: "R1",
    method: "BANK",
  });
  select("Reason for reversal", "Wrong receipt");
  await click("Confirm reversal");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/fees/inv/payments/p/reverse", {
      reason: "Wrong receipt",
    }),
  );
});
it("submits exam charges in minor units for a selected active examination", async () => {
  routes["/school/students/l/fees"] = [];
  routes["/examinations"] = [{ id: "ex", title: "Mocks", status: "ACTIVE" }];
  show();
  await click("View record");
  await click("Fees");
  await click("New invoice");
  select(/Fee category/, "EXAM");
  await screen.findByText(/Mocks/);
  select(/Active examination/, "ex");
  select("Exam fee (KES)", "240.50");
  await click("Issue invoice");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/students/l/fees", {
      kind: "EXAM",
      amount: 24050,
      examination_id: "ex",
    }),
  );
});
