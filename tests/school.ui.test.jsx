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
  client.post.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  routes = {
    "/school/plans": [plan],
    "/academic/learners": [student],
    "/school/students": [student],
    "/school/students/l": { ...student, enrollments: [], guardians: [], documents: [], status_history: [] },
    "/school/admissions/options": {
      workflow: "BOTH",
      initial_payment: "REQUIRED",
      residences: ["DAY", "BOARDING"],
      has_capacity: true,
      classes: [{ class_id: "c", class_name: "Grade 7", available: null }],
    },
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
  client.post.mockImplementation(async (path) =>
    path.endsWith("/preview") ? result(previewResponse()) : result({ id: "ok" }),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function show(role = "admin", roles = [role]) {
  useAuth.mockReturnValue({ role, roles, user: { id: role } });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={cache}>
        <Students />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return cache;
}
const click = async (text) => fireEvent.click(await screen.findByText(text));
const select = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function previewResponse() {
  const paid = routes["/school/admissions/a"].paid;
  return {
    preview_hash: "hash",
    placement: {
      class_name: "Grade 7",
      starts_on: "2027-01-05",
      residence: "DAY",
      allocation_ids: ["s"],
      invoice_amount: 95000,
    },
    fees: {
      initial_payment: "REQUIRED",
      admission_credit: paid,
      balance: 95000 - paid,
      outstanding_now: 30000 - paid,
    },
    can_confirm: paid >= 30000,
  };
}
async function previewPlacement() {
  await waitFor(() => expect(screen.getByText("Preview placement").disabled).toBe(false));
  await click("Preview placement");
  await screen.findByText("Term invoice");
}
async function review() {
  show();
  await click("Admissions");
  await click("Review");
}
it("reads the real detail envelope and enrolls a single class without a stream or guardian bypass", async () => {
  await review();
  await screen.findByText(/Class assigned automatically/);
  expect(screen.queryByLabelText(/Stream override/)).toBeNull();
  await previewPlacement();
  await click("Confirm enrollment");
  expect(client.post).toHaveBeenCalledTimes(1);
  await click(/I verified/);
  await click("Confirm enrollment");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
      guardian_verified: true,
      preview_hash: "hash",
    }),
  );
});
it("offers optional overrides only for matching classes and sends the chosen class", async () => {
  routes["/school/admissions/options"].classes.push(
    { class_id: "w", class_name: "West", available: null },
    { class_id: "x", class_name: "East", available: 0 },
  );
  await review();
  await screen.findByText("West");
  expect(screen.queryByText("East")).toBeNull();
  const override = screen.getByLabelText(/Stream override/);
  expect(override.required).toBe(false);
  select(/Stream override/, "w");
  await previewPlacement();
  await click(/I verified/);
  await click("Confirm enrollment");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
      guardian_verified: true,
      preview_hash: "hash",
      class_id: "w",
    }),
  );
});
it("requires clearance and submits receipt amounts in minor units", async () => {
  routes["/school/admissions/a"] = { ...row, paid: 0 };
  await review();
  await previewPlacement();
  await click("Record payment");
  expect(screen.queryByText("Confirm enrollment")).toBeNull();
  select(/Receipt reference/, "TEST");
  select(/Amount \(KES\)/, "121.05");
  await click(/I independently verified/);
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
  routes["/school/admissions/options"].classes.push({ class_id: "w", class_name: "West", available: null });
  client.post.mockResolvedValueOnce(result(previewResponse()));
  client.post.mockResolvedValueOnce(
    result({
      admission_number: "ADM-123",
      enrollment: { class_name: "West", starts_on: "2027-01-05", invoice: { balance: 9000 } },
    }),
  );
  await review();
  await screen.findByText("West");
  select(/Automatic allocation/, "GENDER");
  await previewPlacement();
  await click(/I verified/);
  await click("Confirm enrollment");
  await screen.findByText("ADM-123");
  expect(client.post).toHaveBeenCalledWith("/school/admissions/a/confirm", {
    guardian_verified: true,
    balance: "GENDER",
    preview_hash: "hash",
  });
});
it("blocks enrollment when the selected grade has no active classes", async () => {
  Object.assign(routes["/school/admissions/options"], { classes: [], has_capacity: false });
  await review();
  await screen.findByText(/No available seats/);
  expect(screen.getByText("Preview placement").disabled).toBe(true);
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
  routes["/school/guardians"] = {
    guardians: [{ id: "g", first_name: "Test", last_name: "Guardian", phone: "0700000000" }],
    has_more: true,
  };
  show();
  await click("Admissions");
  await click("New application");
  expect(client.get.mock.calls.some(([url]) => url.startsWith("/school/guardians"))).toBe(false);
  select(/Search guardians/, "Test");
  await screen.findByText("Test Guardian");
  expect(client.get).toHaveBeenCalledWith("/school/guardians?search=Test&page=1&limit=10");
  await click("Next");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith("/school/guardians?search=Test&page=2&limit=10"),
  );
  await click("Test Guardian");
  select("First name", "Lee");
  select("Last name", "Sample");
  select("Relationship to student", "Guardian");
  select("Birth date", "2013-05-10");
  select(/Gender/, "F");
  select(/Enrollment plan/, "plan-01");
  select(/Residence/, "DAY");
  await click("Check application");
  await screen.findByText("Submit application");
  expect(client.post).toHaveBeenCalledWith(
    "/school/admissions/duplicate-check",
    expect.objectContaining({ guardian_id: "g", first_name: "Lee" }),
  );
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
  client.post
    .mockResolvedValueOnce(result(previewResponse()))
    .mockRejectedValueOnce({ message: "Duplicate receipt", status: 409 });
  await review();
  await previewPlacement();
  await click("Record payment");
  select("Receipt reference", "R1");
  select("Amount (KES)", "250");
  await click(/I independently verified/);
  await click("Verify receipt");
  await screen.findByText("Duplicate receipt");
  expect(screen.getByLabelText("Receipt reference").value).toBe("R1");
  expect(client.post).toHaveBeenCalledTimes(2);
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

it("switches directory layouts and sends status filters to the server", async () => {
  show();
  await click("List");
  expect(screen.getByRole("button", { name: "List" }).getAttribute("aria-pressed")).toBe("true");
  await click("Transferred");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith("/school/students?page=1&limit=20&status=TRANSFERRED"),
  );
  await click("Cards");
  expect(screen.getByRole("button", { name: "Transferred" }).getAttribute("aria-pressed")).toBe("true");
});

it("searches across student pages and opens the selected profile", async () => {
  show();
  await screen.findByText("View record");
  select("Student by name or admission number", "ADM-7");
  fireEvent.click(screen.getByRole("button", { name: "Search all students" }));
  await screen.findByText("Clear search");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith("/academic/learners", {
      params: { page: 1, limit: 20, search: "ADM-7" },
    }),
  );
  await click("View record");
  await screen.findByText(/ADM-7 · Born/);
  expect(screen.getByText("No placement")).toBeTruthy();
  expect(screen.getByText("Verified guardians")).toBeTruthy();
  await click("Close");
  await click("Clear search");
  await screen.findByRole("group", { name: "Filter by status" });
});

it("keeps enrollment completion distinct from acceptance in the pipeline", async () => {
  routes["/school/admissions"] = [{ ...row, learner_id: "l" }];
  show();
  await click("Admissions");
  await click("Accepted");
  await screen.findByText("Enrollment complete");
  expect(client.get).toHaveBeenCalledWith("/school/admissions?page=1&limit=20&stage=ACCEPTED");
  expect(
    screen.getByLabelText("Application progress").querySelector('[aria-current="step"]').textContent,
  ).toBe("Enrolled");
  expect(screen.queryByText("Next · Verify guardian and placement")).toBeNull();
});

it("shows guardian progress without office actions or payment amounts", async () => {
  routes["/school/guardian/applications"] = [
    { id: "a", first_name: "Lee", last_name: "Sample", stage: "OFFERED", plan_id: plan.id },
  ];
  show("guardian");
  const progress = await screen.findByLabelText("Application progress");
  expect(progress.querySelector('[aria-current="step"]').textContent).toBe("Offered");
  expect(screen.queryByText("Review")).toBeNull();
  expect(screen.queryByText(/KES/)).toBeNull();
  expect(
    client.get.mock.calls.every(
      ([url]) => url.startsWith("/school/guardian/") || url.startsWith("/school/plans"),
    ),
  ).toBe(true);
});

async function startDirect() {
  routes["/school/guardians"] = {
    guardians: [{ id: "g", first_name: "June", last_name: "Sample", phone: "0700000000" }],
    has_more: false,
  };
  show();
  await click("Admissions");
  await click("Register student");
  select(/Search guardians/, "June");
  await click("June Sample");
  select("First name", "Lee");
  select("Last name", "Sample");
  select("Birth date", "2013-05-10");
  select("Relationship to student", "Guardian");
  select(/Gender/, "F");
  select(/Enrollment plan/, plan.id);
  select(/Residence/, "DAY");
  await screen.findByText(/Class assigned automatically/);
}
it("registers a learner with verified payment, school allocation and reviewed competing applications", async () => {
  routes["/school/admissions/b"] = { ...row, id: "b", stage: "APPLIED", paid: 0 };
  client.post
    .mockResolvedValueOnce(result({ possible_match: true }))
    .mockResolvedValueOnce(
      result({ ...previewResponse(), review_required: true, competing_application_ids: ["b"] }),
    )
    .mockResolvedValueOnce(
      result({ admission_number: "ADM-204", enrollment: { class_name: "Grade 7", starts_on: "2027-01-05" } }),
    );
  await startDirect();
  await click("Include a verified payment");
  select("Receipt reference", "TRX100");
  select("Amount (KES)", "300");
  await click(/I independently verified/);
  await previewPlacement();
  const input = {
    guardian_id: "g",
    relationship_type: "Guardian",
    first_name: "Lee",
    last_name: "Sample",
    date_of_birth: "2013-05-10",
    gender: "F",
    residence: "DAY",
    plan_id: plan.id,
    payment: { receipt_reference: "TRX100", amount: 30000 },
  };
  expect(client.post).toHaveBeenCalledWith("/school/admissions/direct/preview", input);
  await screen.findByText(/APPLIED ·/);
  await click(/A similar learner/);
  await click(/I reviewed/);
  await click(/I verified/);
  await click(/I approve/);
  fireEvent.click(screen.getByRole("button", { name: "Complete registration" }));
  await screen.findByText("ADM-204");
  expect(client.post).toHaveBeenCalledWith("/school/admissions/direct", {
    ...input,
    preview_hash: "hash",
    guardian_verified: true,
    admission_approved: true,
    reviewed_application_ids: ["b"],
  });
});
it("checks duplicates before direct preview and suppresses deposits under NONE", async () => {
  routes["/school/admissions/options"].initial_payment = "NONE";
  client.post.mockResolvedValueOnce(result({ linked_learner: true }));
  await startDirect();
  expect(screen.queryByText("Include a verified payment")).toBeNull();
  await click("Preview placement");
  await screen.findByText(/already linked/);
  expect(client.post).toHaveBeenCalledTimes(1);
});
it("uses the current enrollment hash for existing learners without creating another identity", async () => {
  show();
  await click("View record");
  await click("Enrollments");
  select(/Enrollment plan/, plan.id);
  select(/Residence/, "DAY");
  select("Reason", "Return to school");
  await previewPlacement();
  fireEvent.click(screen.getByRole("button", { name: "Enroll existing student" }));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/school/students/l/enrollments", {
      plan_id: plan.id,
      residence: "DAY",
      reason: "Return to school",
      preview_hash: "hash",
    }),
  );
});
it("limits opted-in admissions officers to formal intake", async () => {
  routes["/school/admissions/options"].allow_officer_intake = true;
  useAuth.mockReturnValue({
    role: "teacher",
    user: { id: "staff" },
    access: { grants: [{ role_code: "admissions_officer", permissions: ["admissions.manage"] }] },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Students initialView="Admissions" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await screen.findByText("New application");
  expect(screen.queryByText("Register student")).toBeNull();
  expect(screen.queryByText("Review")).toBeNull();
  expect(client.get.mock.calls.some(([url]) => url.startsWith("/school/admissions?"))).toBe(false);
  routes["/school/guardians"] = { guardians: [contact], has_more: false };
  await click("Guardians");
  select(/Search guardians/, "Ruth");
  await screen.findByText("Ruth Sample");
  expect(screen.queryByText("Edit")).toBeNull();
  expect(screen.getByText("Create guardian")).toBeTruthy();
});
it("discards a stale approval and allows re-preview under optional payment", async () => {
  routes["/school/admissions/options"].initial_payment = "OPTIONAL";
  routes["/school/admissions/a"] = { ...row, paid: 0 };
  const optional = {
    ...previewResponse(),
    can_confirm: true,
    fees: { initial_payment: "OPTIONAL", outstanding_now: 0, admission_credit: 0, balance: 95000 },
  };
  client.post
    .mockResolvedValueOnce(result(optional))
    .mockRejectedValueOnce(new Error("Placement changed"))
    .mockResolvedValueOnce(result({ ...optional, preview_hash: "new" }));
  await review();
  await previewPlacement();
  await click(/I verified/);
  await click("Confirm enrollment");
  await screen.findByText("Placement changed");
  expect(screen.queryByText("Confirm enrollment")).toBeNull();
  await previewPlacement();
  expect(screen.getByLabelText(/I verified/).checked).toBe(false);
  await click(/I verified/);
  await click("Confirm enrollment");
  await waitFor(() =>
    expect(client.post).toHaveBeenLastCalledWith("/school/admissions/a/confirm", {
      guardian_verified: true,
      preview_hash: "new",
    }),
  );
});

const contact = {
  id: "family",
  first_name: "Ruth",
  last_name: "Sample",
  phone: "+254712345678",
  email: "ruth@example.org",
  version: "9007199254740995",
};
async function contacts() {
  routes["/school/guardians"] = { guardians: [contact], has_more: false };
  show();
  await click("Guardians");
  select(/Search guardians/, "Ruth");
  await screen.findByText("Ruth Sample");
}
it("submits only changed guardian fields with an exact version and explicit email clearing", async () => {
  await contacts();
  client.patch.mockResolvedValueOnce(result({ ...contact, email: null, version: "9007199254740996" }));
  await click("Edit");
  select("Email", "");
  await click("Update guardian");
  await screen.findByText(/Saved Ruth Sample/);
  expect(client.patch).toHaveBeenCalledWith("/school/guardians/family", {
    expected_version: contact.version,
    email: null,
  });
});
it("keeps conflicting contact edits for review and offers an explicit refresh", async () => {
  await contacts();
  client.patch.mockRejectedValueOnce({ status: 409, message: "Guardian changed" });
  await click("Edit");
  select("Phone", "0711111111");
  await click("Update guardian");
  await screen.findByText("Guardian changed");
  expect(screen.getByLabelText("Phone").value).toBe("0711111111");
  expect(screen.queryByText("Update guardian")).toBeNull();
  await click("Discard draft and refresh contacts");
  expect(screen.queryByLabelText("Phone")).toBeNull();
});
it("requires a contact method and creates a guardian without account privileges", async () => {
  await contacts();
  await click("Create guardian");
  select("Guardian first name", "Ann");
  select("Guardian last name", "Test");
  await click("Save guardian");
  await screen.findByText("Provide a phone number or email.");
  expect(client.post).not.toHaveBeenCalled();
  select("Phone", "0711223344");
  client.post.mockResolvedValueOnce(result({ ...contact, first_name: "Ann", last_name: "Test" }));
  await click("Save guardian");
  await screen.findByText(/Saved Ann Test/);
  expect(client.post).toHaveBeenCalledWith("/school/guardians", {
    first_name: "Ann",
    last_name: "Test",
    phone: "0711223344",
    email: null,
  });
});

async function openRecordTab(tab) {
  await click("View record");
  await screen.findByText(/ADM-7 · Born/);
  fireEvent.click(document.getElementById("tab-record-" + tab));
}
function familyRoutes(rows = []) {
  const original = client.get.getMockImplementation();
  client.get.mockImplementation(async (url, options) =>
    url === "/identity/relationships"
      ? { data: { data: rows, meta: { total_pages: 1 } } }
      : original(url, options),
  );
}
it("corrects personal details without resubmitting an admission number and preserves zero marks", async () => {
  client.patch.mockResolvedValue(result({}));
  show();
  await openRecordTab("Profile");
  await click("Correct name or birth date");
  select("First name", "James");
  await click("Save personal details");
  await waitFor(() =>
    expect(client.patch).toHaveBeenCalledWith("/academic/learners/l", { first_name: "James" }),
  );
  select("Entry mark", "0");
  await click("Update profile");
  await waitFor(() => expect(client.patch).toHaveBeenCalledWith("/school/students/l", { entry_mark: 0 }));
});
it("requests a relationship for the selected student without granting immediate access", async () => {
  familyRoutes();
  routes["/school/guardians"] = { guardians: [contact], has_more: false };
  show();
  await openRecordTab("Guardians");
  await click("Add guardian");
  select(/Search guardians/, "Ruth");
  await click("Ruth Sample");
  select("Relationship to student", "Aunt");
  select("Reason for request", "Family request");
  await click("Request relationship");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/identity/relationships", {
      learner_id: "l",
      guardian_id: "family",
      relationship_type: "Aunt",
      reason: "Family request",
    }),
  );
  expect(client.post).toHaveBeenCalledTimes(1);
});
it("scopes family history to the learner and verifies only after an explicit reason", async () => {
  familyRoutes([
    {
      id: "r",
      learner_id: "l",
      status: "PENDING",
      guardian_first_name: "Ruth",
      guardian_last_name: "Sample",
      relationship_type: "Aunt",
      learner_first_name: "Jamie",
    },
  ]);
  show();
  await openRecordTab("Guardians");
  await click("Verify relationship");
  expect(client.get).toHaveBeenCalledWith("/identity/relationships", {
    params: { learner_id: "l", limit: 10, page: 1 },
  });
  expect(client.post).not.toHaveBeenCalled();
  select("Reason", "Verified in person");
  await click("Confirm verify relationship");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/identity/relationships/r/verify", {
      reason: "Verified in person",
    }),
  );
});
it("protects the primary payer while updating individual guardian roles", async () => {
  familyRoutes();
  routes["/school/students/l"].guardians = [
    { ...contact, relationship_id: "one", primary_payer: true },
    { ...contact, id: "other", relationship_id: "two" },
  ];
  client.put.mockResolvedValue(result({}));
  show();
  await openRecordTab("Guardians");
  expect(screen.getAllByLabelText("Primary payer")[1].disabled).toBe(false);
  fireEvent.click(screen.getAllByLabelText("Emergency contact")[1]);
  fireEvent.click(screen.getAllByText("Save guardian roles")[1]);
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith("/school/students/l/guardians/two/roles", {
      primary_payer: false,
      expected_primary_relationship_id: "one",
      emergency_contact: true,
      authorized_pickup: false,
    }),
  );
});
const placement = {
  id: "p",
  class_id: "c",
  grade_level_id: "g",
  academic_year_id: "year",
  stream: "Grade 7",
  starts_on: "2027-01-05",
  allocation_ids: ["a"],
};
it("shows the original invoice and restricts class moves by grade and year", async () => {
  routes["/academic/years"] = [{ id: "year", name: "Year 2027" }];
  routes["/academic/classes"].push(
    { ...single, id: "w", name: "West" },
    { ...single, id: "z", name: "Different grade", grade_level_id: "g2" },
  );
  routes["/school/students/l"].enrollments = [
    placement,
    {
      ...placement,
      id: "previous",
      starts_on: "2026-12-01",
      ends_on: "2027-01-04",
      invoice_id: "invoice",
      amount: 95000,
      admission_credit: 30000,
      payments: 65000,
      balance: 0,
    },
  ];
  show();
  await openRecordTab("Enrollments");
  await screen.findByText("Term invoice");
  await click("Transfer within grade");
  await screen.findByText("West");
  expect(screen.queryByText("Different grade")).toBeNull();
  select(/Destination class/, "w");
  select("Transfer date", "2027-02-01");
  select("Transfer reason", "Rebalance");
  await click("Confirm class transfer");
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith("/academic/learners/l/placements/transitions", {
      operation: "TRANSFER",
      destination_class_id: "w",
      effective_on: "2027-02-01",
      reason: "Rebalance",
    }),
  );
});
it("keeps single-class placements usable without any stream", async () => {
  routes["/academic/years"] = [];
  routes["/school/students/l"].enrollments = [placement];
  show();
  await openRecordTab("Enrollments");
  await click("Transfer within grade");
  await screen.findByText(/A separate stream is optional/);
  expect(screen.queryByLabelText(/Destination class/)).toBeNull();
  expect(client.post).not.toHaveBeenCalled();
});

const secondStudent = {
  ...student,
  id: "second",
  first_name: "Lydia",
  admission_number: "ADM-12",
  placement_id: "p2",
};
async function promotionRoster(rows = [student]) {
  routes["/academic/classes/c/learners"] = rows;
  show();
  await click("Promotions");
  await screen.findByLabelText(/Current class/);
  select(/Current class/, "c");
  await screen.findByText("Preview promotion");
}
it("previews the entire roster after filtering and preserves transfer exceptions during bulk graduation", async () => {
  await promotionRoster([student, secondStudent]);
  fireEvent.change(screen.getAllByLabelText(/Exception/)[0], { target: { value: "TRANSFER" } });
  select("Reason", "Relocation");
  select("Find a student in this class", "Lydia");
  await click("Graduate remaining students");
  select("Graduation reason", "Completed school");
  await click("Mark for graduation");
  client.post.mockResolvedValueOnce(
    result({
      preview_hash: "mix",
      decisions: [
        { learner_id: "l", name: "Jamie", action: "TRANSFER", reason: "Relocation" },
        {
          learner_id: "second",
          placement_id: "p2",
          name: "Lydia",
          action: "GRADUATE",
          reason: "Completed school",
        },
      ],
    }),
  );
  await click("Preview promotion");
  await screen.findByText("Review year-end decisions");
  expect(client.post).toHaveBeenCalledWith(
    "/school/promotions/preview",
    expect.objectContaining({
      exceptions: [
        { learner_id: "l", action: "TRANSFER", reason: "Relocation" },
        { learner_id: "second", action: "GRADUATE", reason: "Completed school" },
      ],
    }),
  );
  await click("Edit decisions");
  expect(screen.getAllByLabelText("Reason").map((el) => el.value)).toEqual([
    "Relocation",
    "Completed school",
  ]);
});
it("keeps the single eligible class automatic and requires fresh preview after a stale commit", async () => {
  await promotionRoster();
  select(/Exception/, "REPEAT");
  select("Reason", "Repeat grade");
  await click("Preview promotion");
  await screen.findByText(/Select a repetition plan/);
  expect(client.post).not.toHaveBeenCalled();
  select(/Repetition plan/, plan.id);
  await screen.findByText(/Class assigned automatically/);
  expect(screen.queryByLabelText(/Stream override/)).toBeNull();
  select(/Fallback for unknown/, "DAY");
  client.post
    .mockResolvedValueOnce(
      result({
        preview_hash: "old",
        decisions: [
          {
            learner_id: "l",
            action: "REPEAT",
            name: "Jamie",
            destination: { class_name: "Grade 7", invoice_amount: 95000, residence: "DAY" },
          },
        ],
      }),
    )
    .mockRejectedValueOnce({ status: 409, message: "Promotion changed" });
  await click("Preview promotion");
  await click("Commit promotion");
  await screen.findByText("Promotion changed");
  expect(screen.getByText("Commit promotion").disabled).toBe(true);
  expect(client.post).toHaveBeenLastCalledWith(
    "/school/promotions/commit",
    expect.objectContaining({
      preview_hash: "old",
      repeat_plan_id: plan.id,
      default_residence: "DAY",
      exceptions: [{ learner_id: "l", action: "REPEAT", reason: "Repeat grade" }],
    }),
  );
  await click("Edit decisions");
  expect(screen.getByLabelText("Reason").value).toBe("Repeat grade");
});
it("blocks review when the server roster changed", async () => {
  await promotionRoster();
  select(/Promotion plan/, plan.id);
  client.post.mockResolvedValueOnce(
    result({ preview_hash: "changed", decisions: [{ learner_id: "different", action: "PROMOTE" }] }),
  );
  await click("Preview promotion");
  await screen.findByText(/Roster changed/);
  expect(screen.queryByText("Commit promotion")).toBeNull();
});
it("scopes the archive by status and opens graduation history without reactivation", async () => {
  const graduate = { ...student, status: "GRADUATED" };
  routes["/school/students"] = [graduate];
  Object.assign(routes["/school/students/l"], {
    status: "GRADUATED",
    status_history: [{ status: "GRADUATED", effective_on: "2026-11-01", reason: "Completed final grade" }],
  });
  show();
  await click("Alumni");
  await click("View history");
  await screen.findByText("Completed final grade");
  expect(screen.queryByText("Change status")).toBeNull();
  expect(client.get).toHaveBeenCalledWith("/school/students?page=1&limit=20&status=GRADUATED");
  await click("Close");
  await click("Transferred out");
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith("/school/students?page=1&limit=20&status=TRANSFERRED"),
  );
  expect(screen.queryByText("View history")).toBeNull();
});
it.each(["parent", "teacher"])("hides year-end and archive tools for %s", (role) => {
  show(role);
  expect(screen.queryByText("Alumni")).toBeNull();
  expect(screen.queryByText("Promotions")).toBeNull();
  expect(client.get.mock.calls.some(([url]) => url.includes("status=GRADUATED"))).toBe(false);
});

it("confirms an atomic payer transfer without first clearing the old payer", async () => {
  familyRoutes();
  routes["/school/students/l"].guardians = [
    { ...contact, relationship_id: "one", primary_payer: true },
    { ...contact, first_name: "Alex", relationship_id: "two", authorized_pickup: true },
  ];
  client.put.mockClear().mockResolvedValue(result({}));
  show();
  await openRecordTab("Guardians");
  fireEvent.click(screen.getAllByLabelText("Primary payer")[1]);
  window.confirm.mockReturnValueOnce(false);
  await click("Confirm payer change");
  expect(client.put).not.toHaveBeenCalled();
  expect(window.confirm).toHaveBeenCalledWith("Make Alex Sample the primary payer for Jamie Sample in place of Ruth Sample?");
  await click("Confirm payer change");
  await waitFor(() => expect(client.put).toHaveBeenCalledWith("/school/students/l/guardians/two/roles", {
    primary_payer: true, expected_primary_relationship_id: "one", authorized_pickup: true, emergency_contact: false,
  }));
  expect(client.put).toHaveBeenCalledTimes(1);
});

it("shows only the selected child's consent history and requires fresh agreement after withdrawal", async () => {
  const grant = { id: "active", purpose: "PHOTO", relationship_id: "l", granted_at: "2027-04-02", notice_version: "1" };
  Object.assign(routes, {
    "/school/guardian/applications": [],
    "/school/guardian/relationships": [student],
    "/school/guardian/consent-notices": { notice_version: "1", purposes: { PHOTO: "Store a photo" } },
    "/school/guardian/consents": [grant, { ...grant, id: "other", relationship_id: "sibling" }],
  });
  show("parent");
  await click("Consent");
  await screen.findByText(/Jamie Sample ·/);
  select(/Child or application/, "l");
  await screen.findByText("Active consent");
  client.post.mockImplementationOnce(async () => {
    routes["/school/guardian/consents"] = [{ ...grant, withdrawn_at: "2027-04-05" }, { ...grant, id: "other", relationship_id: "sibling" }];
    return result({});
  });
  await click("Withdraw consent");
  await screen.findByText("Consent ended");
  expect(client.post).toHaveBeenCalledWith("/school/guardian/consents/active/withdraw", {});
  expect(screen.getByRole("checkbox").checked).toBe(false);
  expect(screen.getByText(/Ended 2027-04-05/)).toBeTruthy();
});

const importReport = {
  valid:true,preview_hash:"reviewed",summary:{total:1,accepted:1,new_guardians:1,existing_guardians:0},
  rows:[{row:2,guardian_action:"CREATE",class_name:"Grade 7",invoice_amount:95000}],errors:[],
};
async function upload(name="learners.csv",content="sample"){
  fireEvent.change(await screen.findByLabelText("Choose import file"), {target:{files:[new File([content],name)]}});
  await click("Preview import");
}
it("previews and confirms the same direct enrollment without requiring a stream", async()=>{
  client.post.mockResolvedValueOnce(result(importReport)).mockResolvedValueOnce(result({rows:[{row:2,admission_number:"ADM-900"}]}));
  const cache = show();
  const metric = ["admin-overview", "/academic/learners"];
  cache.setQueryData(metric, {total: 10});
  await click("Bulk import");
  await screen.findByText("Formal applications");
  select("Admission workflow","DIRECT");
  select("Enrollment plan",plan.id);
  await upload();
  await screen.findByText("1 of 1 rows accepted");
  const payload={plan_id:plan.id,mode:"DIRECT",format:"csv",content:btoa("sample")};
  expect(client.post).toHaveBeenCalledWith("/school/admissions/import/preview",payload);
  expect(screen.getByText("Confirm import").disabled).toBe(true);
  await click(/I verified every guardian/);
  expect(screen.getByText("Confirm import").disabled).toBe(true);
  await click(/I approve these enrollments/);
  await click("Confirm import");
  await screen.findByText(/ADM-900/);
  expect(cache.getQueryState(metric).isInvalidated).toBe(true);
  expect(client.post).toHaveBeenCalledWith("/school/admissions/import/commit",{...payload,preview_hash:"reviewed",confirm:true,guardian_verified:true,admission_approved:true});
});
it("keeps invalid rows out of commit and clears review on file replacement",async()=>{
  client.post.mockResolvedValueOnce(result({...importReport,valid:false,preview_hash:null,summary:{...importReport.summary,total:2},errors:[{row:3,code:"DUPLICATE_ROW"}]}));
  show();
  await click("Bulk import");
  await screen.findByText("Formal applications");
  select("Enrollment plan",plan.id);
  await upload();
  await screen.findByText(/Remove the repeated record/);
  expect(screen.queryByText("Confirm import")).toBeNull();
  await click("Show all rows");
  screen.getByText("Row 2");
  await click("Change file or settings");
  expect(screen.getByText("Preview import").disabled).toBe(true);
  expect(client.post).toHaveBeenCalledTimes(1);
});
it("keeps standalone Excel imports independent of plans and discards stale approvals",async()=>{
  client.post.mockResolvedValueOnce(result({...importReport,rows:[{row:2,guardian_action:"CREATE"}]})).mockRejectedValueOnce({status:409});
  show();
  await click("Bulk import");
  await click("Guardians only");
  expect(screen.queryByLabelText("Enrollment plan")).toBeNull();
  await upload("contacts.XLSX");
  await click("I reviewed all new contacts.");
  await click("Confirm import");
  await screen.findByText(/Records or settings changed/);
  expect(client.post).toHaveBeenLastCalledWith("/school/guardians/import/commit",{content:btoa("sample"),format:"xlsx",preview_hash:"reviewed",confirm:true});
  expect(screen.getByText("Preview import").disabled).toBe(true);
  expect(client.post).toHaveBeenCalledTimes(2);
});
it("rejects oversized or unsupported files before sending",async()=>{
  show();
  await click("Bulk import");
  await click("Guardians only");
  await upload("bad.xls");
  await screen.findByText(/Choose a non-empty CSV/);
  await upload("large.csv","a".repeat(67501));
  await screen.findByText(/File exceeds/);
  expect(client.post).not.toHaveBeenCalled();
});
it.each(["parent","teacher","staff","learner"])("hides bulk imports for %s",role=>{
  show(role);
  expect(screen.queryByText("Bulk import")).toBeNull();
});
it("allows a multi-role administrator to review an existing guardian and submit a formal application",async()=>{
  routes["/school/admissions/options"].workflow="FORMAL";
  show("teacher",["teacher","admin"]);
  await click("Bulk import");
  await screen.findByText("Formal applications");
  expect(screen.queryByText("Direct enrollment")).toBeNull();
  select("Enrollment plan",plan.id);
  const saved = { guardian_name: "Test Guardian", guardian_email_masked: "t•••@•••", guardian_phone_masked: null };
  routes["/school/admissions/import/guardians/g/verification"] = {...saved, phone:"0712345678", account_email:"private@example.org"};
  client.post.mockResolvedValueOnce(result({...importReport,rows:[{row:2,guardian_id:"g",guardian_action:"REUSE",student_name:"Ada Ali",relationship_type:"Parent",...saved}]}))
    .mockResolvedValueOnce(result({rows:[{row:2,admission_id:"a"}]}));
  await upload();
  await click("Review guardian for row 2");
  await screen.findByText("Saved guardian record");
  expect(client.get.mock.calls.some(([path]) => path === "/identity/guardians/g")).toBe(false);
  expect(screen.queryByText(/0712345678|private@example.org/)).toBeNull();
  expect(screen.getByLabelText(/I verified every guardian/).disabled).toBe(true);
  await click("I verified this relationship");
  screen.getByText("1 of 1 existing guardians reviewed");
  await click(/I verified every guardian/);
  await click("Confirm import");
  await screen.findByText("Import complete");
  expect(client.post).toHaveBeenLastCalledWith("/school/admissions/import/commit",{
    mode:"FORMAL",plan_id:plan.id,content:btoa("sample"),format:"csv",confirm:true,guardian_verified:true,preview_hash:"reviewed",
  });
});
it("requests a private guardian template as a binary download",async()=>{
  show();
  await click("Bulk import");
  await click("Guardians only");
  const clickLink=vi.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(()=>{});
  const create=URL.createObjectURL;
  URL.createObjectURL=vi.fn(()=>"blob:template");
  try {
    client.get.mockResolvedValueOnce({data:new Blob(["headers"],{type:"text/csv"})});
    await click("CSV template");
    await waitFor(()=>expect(clickLink).toHaveBeenCalled());
    expect(client.get).toHaveBeenCalledWith("/school/guardians/import/template",{params:{format:"csv"},responseType:"blob"});
  } finally {URL.createObjectURL=create;}
});

it("reviews shared guardians and class estimates without limiting approval to filtered rows", async () => {
  routes["/school/admissions/import/guardians/g/verification"] = {
    guardian_name:"Rose Ali", guardian_phone_masked:"+254•••••1234", guardian_email_masked:null,
  };
  const family = {
    guardian_action: "REUSE", guardian_review_required: true, guardian_id: "g",
    guardian_name: "Rose Ali", guardian_phone_masked: "+254•••••1234",
    relationship_type: "Parent", starts_on: "2027-01-05",
  };
  client.post.mockResolvedValueOnce(result({
    ...importReport,
    summary: {
      total: 2, accepted: 2, new_guardians: 0, existing_guardians: 1,
      guardian_review_rows: [2, 3], shared_guardian_rows: 1, invoice_total: 215000,
      placements: [
        { class_id: "e", class_name: "Grade 7 East", students: 1, invoice_total: 95000 },
        { class_id: "w", class_name: "Grade 7 West", students: 1, invoice_total: 120000 },
      ],
    },
    rows: [
      { ...family, row: 2, student_name: "Ada Ali", class_id: "e", class_name: "Grade 7 East",
        placement_mode: "AUTOMATIC", invoice_amount: 95000 },
      { ...family, row: 3, student_name: "Eli Ali", shared_with_row: 2, class_id: "w",
        class_name: "Grade 7 West", placement_mode: "MANUAL", invoice_amount: 120000 },
    ],
  })).mockResolvedValueOnce(result({ rows: [{ row: 2, admission_number: "A1" }, { row: 3, admission_number: "A2" }] }));
  show();
  await click("Bulk import");
  await screen.findByText("Formal applications");
  select("Admission workflow", "DIRECT");
  select("Enrollment plan", plan.id);
  await upload();
  await screen.findByText(/Total invoices.*2,150/);
  screen.getByText(/Automatic · 2027-01-05/);
  screen.getByText(/Manual override · 2027-01-05/);
  expect(screen.queryByText(/Test Guardian/)).toBeNull();
  await click("Shared rows · 1");
  screen.getByText("Same guardian as row 2");
  screen.getByText("Rose Ali · Parent");
  screen.getByText("+254•••••1234");
  expect(screen.queryByText("Ada Ali")).toBeNull();
  await click("Review guardian for row 3");
  await screen.findByText("Saved guardian record");
  screen.getByText("0 of 1 existing guardians reviewed");
  screen.getByText("Row 2 · Ada Ali · Parent");
  screen.getByText("Row 3 · Eli Ali · Parent");
  await click("I verified all 2 relationships");
  await click("Existing guardian rows · 2");
  screen.getByText("1 of 1 existing guardians reviewed");
  expect(screen.queryByText("Saved guardian record")).toBeNull();
  fireEvent.change(screen.getByLabelText("Search preview rows"), { target: { value: "ada" } });
  screen.getByText("Ada Ali");
  expect(screen.queryByText("Eli Ali")).toBeNull();
  await click("Grade 7 West");
  screen.getByText("Eli Ali");
  expect(screen.queryByText("Ada Ali")).toBeNull();
  await click(/I verified every guardian/);
  await click(/I approve these enrollments/);
  await click("Confirm import");
  await screen.findByText("2 student enrollments saved.");
  expect(client.post).toHaveBeenLastCalledWith("/school/admissions/import/commit", {
    plan_id: plan.id, mode: "DIRECT", format: "csv", content: btoa("sample"),
    preview_hash: "reviewed", confirm: true, guardian_verified: true, admission_approved: true,
  });
});

it("shows only masked contact hints for standalone previews and resets an empty search", async () => {
  client.post.mockResolvedValueOnce(result({
    ...importReport, rows: [{ row: 2, guardian_action: "CREATE", guardian_name: "Rose Ali",
      guardian_email_masked: "r•••@•••", guardian_phone_masked: null, email: "raw@example.org" }],
  }));
  show();
  await click("Bulk import");
  await click("Guardians only");
  await upload();
  await screen.findByText("Rose Ali");
  screen.getByText("r•••@•••");
  expect(screen.queryByText(/raw@example|Total invoices/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Search preview rows"), { target: { value: "unknown" } });
  await click(/Clear filters/);
  screen.getByText("Rose Ali");
  expect(screen.getByText("Confirm import").disabled).toBe(true);
});

it("requires each distinct guardian, clears approvals on undo and resets on file replacement", async () => {
  const rows = ["a", "b"].map((id, i) => ({
    row: i + 2, guardian_id: id, guardian_action: "REUSE", guardian_name: "Alex Test",
    guardian_email_masked: "a•••@•••", guardian_phone_masked: null, relationship_type: "Parent",
    student_name: i ? "Sam Test" : "Kim Test",
  }));
  const report = { ...importReport, rows, summary: { total: 2, accepted: 2, existing_guardians: 2, new_guardians: 0 } };
  client.post.mockResolvedValueOnce(result(report)).mockResolvedValueOnce(result(report));
  for (const row of rows) routes["/school/admissions/import/guardians/" + row.guardian_id + "/verification"] = row;
  show();
  await click("Bulk import");
  await screen.findByText("Formal applications");
  select("Admission workflow", "DIRECT");
  select("Enrollment plan", plan.id);
  await upload();
  await click("Pending guardians · 2");
  await click("Review guardian for row 2");
  await click("I verified this relationship");
  screen.getByText("1 of 2 existing guardians reviewed");
  expect(screen.getByText("Confirm import").disabled).toBe(true);
  await click("Review guardian for row 3");
  await click("I verified this relationship");
  await click(/I verified every guardian/);
  await click(/I approve these enrollments/);
  expect(screen.getByText("Confirm import").disabled).toBe(false);
  await click("Undo guardian review for row 2");
  expect(screen.getByLabelText(/I verified every guardian/).checked).toBe(false);
  expect(screen.getByLabelText(/I approve these enrollments/).checked).toBe(false);
  expect(screen.getByText("Confirm import").disabled).toBe(true);
  await click("Change file or settings");
  await upload("another.csv");
  await screen.findByText("0 of 2 existing guardians reviewed");
  expect(client.post).toHaveBeenCalledTimes(2);
});

it("blocks approval after a failed lookup or changed guardian details", async () => {
  const row = { row: 2, guardian_id: "g", guardian_action: "REUSE", guardian_name: "Alex Test",
    guardian_phone_masked: "+254•••••1234", student_name: "Kim Test", relationship_type: "Parent" };
  client.post.mockResolvedValueOnce(result({ ...importReport, rows: [row] }));
  show();
  await click("Bulk import");
  await screen.findByText("Formal applications");
  select("Enrollment plan", plan.id);
  await upload();
  await click("Review guardian for row 2");
  await screen.findByText("Retry");
  expect(screen.getByText("Confirm import").disabled).toBe(true);
  routes["/school/admissions/import/guardians/g/verification"] = { ...row, guardian_phone_masked: "+254•••••5678" };
  await click("Retry");
  await screen.findByText(/saved details could not be matched/);
  expect(screen.queryByText("I verified this relationship")).toBeNull();
  expect(screen.getByText("Confirm import").disabled).toBe(true);
});
