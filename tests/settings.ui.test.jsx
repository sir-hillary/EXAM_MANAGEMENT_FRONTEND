import OperationalReadiness from "../src/features/settings/OperationalReadiness";
import SetupResume from "../src/features/settings/SetupResume";
import SchoolOnboarding from "../src/features/settings/SchoolOnboarding";
import SchoolBranding from "../src/SchoolBranding";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { navigationFor } from "../src/components/layout/navigation";
import AppShell from "../src/components/layout/AppShell";
import { useAuth } from "../src/context/AuthContext";
import { authApi } from "../src/api";
import client from "../src/api/client";
import UserManagement from "../src/features/settings/UserManagement";
import Account from "../src/features/settings/Account";
import SchoolSettings from "../src/features/settings/SchoolSettings";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({
  default: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), post: vi.fn() },
}));
vi.mock("../src/api", () => ({
  authApi: { changePassword: vi.fn() },
  communicationsApi: { unreadCount: vi.fn().mockResolvedValue({ data: { unread_count: 0 } }) },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const learner = {
  id: "p",
  first_name: "Ada",
  last_name: "Test",
  account_id: "account",
  account_is_active: true,
  is_active: true,
};
const page = (row) => ({ data: { data: [row], meta: { total: 1, page: 1, total_pages: 1 } } });
function mount(child) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/account"]}>
        <SchoolBranding>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/account" element={child} />
          </Route>
        </Routes>
        </SchoolBranding>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { name: "School Management System" } }) }));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  useAuth.mockReturnValue({
    logout: vi.fn(),
    role: "admin",
    roles: ["admin"],
    user: { id: "a", role: "admin", display_name: "School Admin", email: "admin@example.test" },
  });
  client.get.mockResolvedValue(page(learner));
  client.post.mockResolvedValue({ data: { data: {} } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem("school.display");
  vi.clearAllMocks();
});

it.each(["teacher", "learner", "parent", "admin", "SCHOOL_ADMIN"])(
  "limits management links for %s",
  (role) => {
    const paths = navigationFor(role).flatMap((s) => s.items.map((i) => i.to));
    expect(paths).toContain("/account");
    for (const path of ["/users", "/settings"])
      expect(paths.includes(path)).toBe(["admin", "SCHOOL_ADMIN"].includes(role));
  },
);

it("shows the active academic year and links directly to fee setup", async () => {
  client.get.mockResolvedValue(
    page({ id: "y", name: "School year", starts_on: "2026-01-01", ends_on: "2026-12-31" }),
  );
  mount(<SchoolSettings />);
  await screen.findByText(/Active year · School year/);
  expect(screen.getByRole("link", { name: /Fee plans/ }).getAttribute("href")).toBe("/settings/fee-plans");
});

it("requires a reason before disabling login and keeps the dialog open after rejection", async () => {
  const u = mount(<UserManagement />);
  await u.click(await screen.findByText("Deactivate login"));
  await u.click(screen.getByText("Confirm deactivate login"));
  expect(client.post).not.toHaveBeenCalled();
  client.post.mockRejectedValueOnce(new Error("Account already changed"));
  await u.type(screen.getByLabelText("Reason"), "  Transferred  ");
  await u.click(screen.getByText("Confirm deactivate login"));
  await screen.findByText("Account already changed");
  expect(client.post).toHaveBeenCalledWith("/identity/learners/p/account/deactivate", {
    reason: "Transferred",
  });
  expect(screen.getByLabelText("Reason").value.trim()).toBe("Transferred");
});
it("uses the guardian account route and warns about the profile", async () => {
  const u = mount(<UserManagement />);
  await screen.findByText("Deactivate login");
  await u.click(screen.getByRole("tab", { name: "Guardians" }));
  await u.click(await screen.findByText("Deactivate login"));
  screen.getByText(/guardian profile will also be deactivated/i);
  await u.type(screen.getByLabelText("Reason"), "Requested");
  await u.click(screen.getByText("Confirm deactivate login"));
  await screen.findByText("Access updated.");
  expect(client.post).toHaveBeenCalledWith("/identity/guardians/p/account/deactivate", {
    reason: "Requested",
  });
});
it("offers verification for pending links and sends the relationship ID", async () => {
  client.get.mockResolvedValue(
    page({ id: "r", status: "PENDING", guardian_first_name: "Pat", learner_first_name: "Ada" }),
  );
  const u = mount(<UserManagement />);
  await u.click(screen.getByRole("tab", { name: "Family access" }));
  await u.click(await screen.findByText("Verify relationship"));
  expect(screen.queryByText("Revoke access")).toBeNull();
  await u.type(screen.getByLabelText("Reason"), "Records checked");
  await u.click(screen.getByText("Confirm verify relationship"));
  await screen.findByText("Access updated.");
  expect(client.post).toHaveBeenCalledWith("/identity/relationships/r/verify", { reason: "Records checked" });
});
it("applies display preferences and clears sensitive fields on cancel", async () => {
  const u = mount(<Account />);
  await u.click(screen.getByLabelText("Larger text"));
  expect(document.documentElement.classList.contains("school-large")).toBe(true);
  await u.click(screen.getByText("Change password"));
  await u.type(screen.getByLabelText("Current password"), "Example123");
  await u.click(screen.getByLabelText("Show Current password"));
  await u.click(screen.getByText("Cancel"));
  await u.click(screen.getByText("Change password"));
  expect(screen.getByLabelText("Current password").value).toBe("");
  expect(screen.getByLabelText("Current password").type).toBe("password");
  await u.type(screen.getByLabelText("Current password"), "Example123");
  await u.type(screen.getByLabelText("New password"), "Changed45678");
  await u.type(screen.getByLabelText("Confirm new password"), "Changed45678");
  await u.click(screen.getByText("Update password"));
  await waitFor(() =>
    expect(authApi.changePassword).toHaveBeenCalledWith({
      current_password: "Example123",
      new_password: "Changed45678",
    }),
  );
  expect(useAuth().logout).toHaveBeenCalledOnce();
  expect(localStorage.getItem("school.display")).toBe('{"large":true}');
});

const root = "/school/settings";
const wrapped = (data) => ({ data: { data } });
const snapshot = {
  revision: "9007199254740993",
  sections: { profile: { name: "Test Academy", knec_code: "00123" } },
};
function setupSettings(extra = {}) {
  client.get.mockImplementation(
    async (path) => ({ [root]: wrapped(snapshot), ...extra })[path] ?? page(learner),
  );
  return mount(<SchoolSettings />);
}

it("saves just the selected section and preserves string identifiers and revisions", async () => {
  const u = setupSettings();
  client.patch.mockResolvedValueOnce(
    wrapped({ revision: "9007199254740994", sections: { profile: { name: "New Academy" } } }),
  );
  await u.click(await screen.findByText("School profile"));
  const input = screen.getByLabelText("School name");
  await u.clear(input);
  await u.type(input, "New Academy");
  fetch.mockResolvedValue({ ok: true, json: async () => ({ data: { name: "New Academy" } }) });
  await u.type(screen.getByLabelText("Reason for change"), " Rename ");
  await u.click(screen.getByText("Save changes"));
  await screen.findByText(/Revision 9007199254740994/);
  expect(client.patch).toHaveBeenCalledWith(root, {
    expected_revision: snapshot.revision,
    reason: "Rename",
    changes: { profile: { name: "New Academy", knec_code: "00123" } },
  });
  await waitFor(() => expect(document.title).toBe("New Academy · School Management"));
  expect(screen.getAllByText("New Academy").length).toBeGreaterThan(1);
});

it("keeps stale edits for review and requires explicit reload", async () => {
  const u = setupSettings();
  client.patch.mockRejectedValueOnce({ status: 409, message: "Revision changed" });
  await u.click(await screen.findByText("Admission numbers"));
  await u.type(screen.getByLabelText("Reason for change"), "Format");
  await u.click(screen.getByText("Save changes"));
  await screen.findByText("Revision changed");
  expect(screen.getByLabelText("Reason for change").value).toBe("Format");
  expect(screen.getByText("Save changes").disabled).toBe(true);
  expect(client.patch).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ changes: { admissions: { prefix: "ADM-", minimum_digits: 1 } } }),
  );
  await u.click(screen.getByText("Discard draft and reload latest"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("resets one configured section and displays its audit history", async () => {
  const u = setupSettings({
    [root + "/history"]: page({
      id: "a",
      action: "SCHOOL_CONFIGURATION_UPDATED",
      metadata: { sections: ["profile"], revision: "9", reason: "Removed branding" },
      occurred_at: "2026-01-02",
    }),
  });
  client.patch.mockResolvedValueOnce(wrapped({ revision: "9", sections: {} }));
  await u.click(await screen.findByText("School profile"));
  await u.click(screen.getByLabelText(/Reset this section/));
  await u.type(screen.getByLabelText("Reason for change"), "Removed branding");
  await u.click(screen.getByText("Confirm reset"));
  await screen.findByText(/Revision 9 ·/);
  expect(client.patch).toHaveBeenCalledWith(root, expect.objectContaining({ changes: { profile: null } }));
  await u.click(screen.getByText("Change history"));
  await screen.findByText("Removed branding");
});

it("previews the saved scale and sends only editable fields to create a version", async () => {
  const path = root + "/grading-scales";
  const scale = { id: "scale", name: "National", version: 2, division_id: null };
  const bands = [
    { code: "C", minimum_percentage: 0 },
    { code: "B", minimum_percentage: 60, grade_points: 0 },
  ];
  const u = setupSettings({
    [path]: page(scale),
    [path + "/scale"]: wrapped({
      ...scale,
      bands: bands.map((b) => ({ ...b, id: "old", maximum_percentage: 100 })),
    }),
  });
  client.post.mockResolvedValueOnce(wrapped({ band: bands[1] }));
  await u.click(screen.getByText("Grading scales"));
  await u.click(await screen.findByText("National · v2"));
  await u.type(await screen.findByLabelText("Score (%)"), "60");
  await u.click(screen.getByText("Preview grade"));
  await screen.findByText(/Grade · B/);
  expect(client.post).toHaveBeenCalledWith(path + "/scale/preview", { percentage: 60 });
  await u.click(screen.getByText("Create new version"));
  await u.type(screen.getByLabelText("Reason for change"), "Review");
  expect(screen.getByText("Create version 3").disabled).toBe(true);
  await u.click(screen.getByText("Remove points from this draft"));
  await u.click(screen.getByText("Create version 3"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(path, {
      name: "National",
      expected_version: 2,
      bands: [
        { code: "C", minimum_percentage: 0 },
        { code: "B", minimum_percentage: 60 },
      ],
      reason: "Review",
    }),
  );
});

it.each(["teacher", "learner", "parent"])("does not fetch configuration for %s", (role) => {
  useAuth.mockReturnValue({ role, roles: [role], user: { id: "u", role } });
  mount(<Account />);
  expect(client.get.mock.calls.some(([url]) => url.startsWith(root))).toBe(false);
});

const division = { id: "d1", name: "Middle years", is_active: true };
const exams = root + "/divisions/d1/examinations";
const config = {
  id: "v2",
  division_id: "d1",
  division_name: division.name,
  level: "JUNIOR_SCHOOL",
  version: 2,
  primary_color: "#215333",
  points_enabled: true,
  created_at: "2027-01-01",
  reason: "Updated guide",
  bands: [
    { minimum_percentage: 0, maximum_percentage: 80, code: "BE", grade_points: 0 },
    { minimum_percentage: 80, maximum_percentage: 100, code: "EE", grade_points: 8 },
  ],
};
async function openDivision(configuration = config) {
  const u = setupSettings({
    "/academic/divisions": page(division),
    [exams]: wrapped({ division, version: configuration?.version || 0, configuration }),
    [exams + "/versions"]: page({ ...config, version: 1, id: "v1" }),
    [exams + "/versions/1"]: wrapped({
      division,
      version: 1,
      configuration: { ...config, version: 1, id: "v1", division_name: "Archived name" },
    }),
  });
  await u.click(screen.getByText("Division exams"));
  await u.click(await screen.findByText(division.name));
  return u;
}

it("saves branding only for deferred divisions and clears disabled points and derived fields", async () => {
  const u = await openDivision();
  client.put.mockResolvedValueOnce(
    wrapped({
      division,
      version: 3,
      configuration: { ...config, version: 3, bands: [], level: "ECDE", points_enabled: false },
    }),
  );
  await u.click(await screen.findByText("Edit settings"));
  await u.selectOptions(screen.getByLabelText("School level"), "ECDE");
  expect(screen.queryByLabelText("Points")).toBeNull();
  await u.type(screen.getByLabelText("Report heading (optional)"), "Early years report");
  await screen.findByText("Early years report");
  await u.type(screen.getByLabelText("Reason for change"), "Approved");
  await u.click(screen.getByText("Save version 3"));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith(exams, {
      expected_version: 2,
      level: "ECDE",
      primary_color: "#215333",
      report_heading: "Early years report",
      reason: "Approved",
      points_enabled: false,
      bands: [],
    }),
  );
  await screen.findByText("Branding only");
  expect(screen.queryByText("Marks calculator")).toBeNull();
});

it("validates thresholds and preserves zero points and a stale Junior School draft", async () => {
  const u = await openDivision();
  client.put.mockRejectedValueOnce({ status: 409, message: "Changed elsewhere" });
  await u.click(await screen.findByText("Edit settings"));
  const codes = screen.getAllByLabelText("Code");
  await u.clear(codes[1]);
  await u.type(codes[1], "be");
  await screen.findByText(/unique code/);
  await u.clear(codes[1]);
  await u.type(codes[1], "EE1");
  await u.type(screen.getByLabelText("Reason for change"), "Revision");
  await u.click(screen.getByText("Save version 3"));
  await screen.findByText("Discard draft and reload latest");
  expect(client.put.mock.calls[0][1].bands).toEqual([
    { code: "BE", minimum_percentage: 0, grade_points: 0 },
    { code: "EE1", minimum_percentage: 80, grade_points: 8 },
  ]);
  expect(codes[1].value).toBe("EE1");
  expect(screen.getByText("Save version 3").disabled).toBe(true);
});
it("previews a pinned historical version using the server band even when display rounding reaches a threshold", async () => {
  const u = await openDivision();
  await u.click(await screen.findByRole("button", { name: /Version 1/ }));
  await screen.findAllByText("Archived name");
  expect(screen.queryByText("Edit settings")).toBeNull();
  client.post.mockResolvedValueOnce(
    wrapped({ percentage: 80, points_enabled: true, band: { code: "BE", grade_points: 0 } }),
  );
  await u.type(screen.getByLabelText("Marks earned"), "799.99");
  await u.type(screen.getByLabelText("Out of"), "1000");
  await screen.findByText("80.00% · BE");
  expect(screen.getByText("0 points")).toBeTruthy();
  expect(client.post).toHaveBeenCalledWith(exams + "/preview", {
    marks_obtained: 799.99,
    maximum_marks: 1000,
    version: 1,
  });
  await u.clear(screen.getByLabelText("Out of"));
  expect(screen.queryByText("80.00% · BE")).toBeNull();
});
it("starts at version zero and limits points to Junior School", async () => {
  const u = await openDivision(null);
  await u.click(await screen.findByText("Configure division"));
  await u.selectOptions(screen.getByLabelText("School level"), "UPPER_PRIMARY");
  expect(screen.queryByText("Award Junior School points")).toBeNull();
  expect(screen.getAllByLabelText("Code").length).toBe(2);
  await u.selectOptions(screen.getByLabelText("School level"), "JUNIOR_SCHOOL");
  await u.click(screen.getByText("Award Junior School points"));
  expect(screen.getAllByLabelText("Points").length).toBe(2);
  expect(screen.getByText("Save version 1")).toBeTruthy();
});
it("renders division change events without school section metadata", async () => {
  const u = setupSettings({
    [root + "/history"]: page({
      id: "e",
      action: "DIVISION_EXAM_CONFIGURED",
      metadata: { level: "UPPER_PRIMARY", version: 1 },
      occurred_at: "2027-01-01",
    }),
  });
  await u.click(screen.getByText("Change history"));
  await screen.findByText(/Division exams · UPPER PRIMARY · v1/);
});
it("hides division settings for a teacher", () => {
  useAuth.mockReturnValue({ role: "teacher", roles: ["teacher"], user: { id: "t" } });
  setupSettings();
  expect(screen.queryByText("Division exams")).toBeNull();
  expect(client.get.mock.calls.some(([path]) => path === exams)).toBe(false);
});

it("retains explicit zero and strips derived fields when versioning an eligible Junior School scale", async () => {
  const path = root + "/grading-scales";
  const scale = { id: "junior", name: "Junior", version: 2, division_id: division.id };
  const u = setupSettings({
    [path]: page(scale),
    [path + "/junior"]: wrapped({ ...scale, bands: config.bands }),
    [exams]: wrapped({ division, version: 2, configuration: config }),
  });
  await u.click(screen.getByText("Grading scales"));
  await u.click(await screen.findByText("Junior · v2"));
  await u.click(await screen.findByText("Create new version"));
  await screen.findAllByLabelText("Grade points");
  await u.type(screen.getByLabelText("Reason for change"), "Reviewed");
  await u.click(screen.getByText("Create version 3"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(path, {
      name: "Junior",
      division_id: division.id,
      expected_version: 2,
      reason: "Reviewed",
      bands: [
        { code: "BE", minimum_percentage: 0, grade_points: 0 },
        { code: "EE", minimum_percentage: 80, grade_points: 8 },
      ],
    }),
  );
});

it("saves admission routes and payment policy independently of numbering", async () => {
  const u = setupSettings();
  const value = { workflow: "BOTH", initial_payment: "NONE" };
  client.patch.mockResolvedValueOnce(
    wrapped({ revision: "9007199254740994", sections: { admission_registration: value } }),
  );
  await u.click(await screen.findByText("Admission policy"));
  await u.selectOptions(screen.getByLabelText(/Admission route/), "BOTH");
  await u.selectOptions(screen.getByLabelText(/Initial admission payment/), "NONE");
  await u.type(screen.getByLabelText("Reason for change"), "Collect later");
  await u.click(screen.getByText("Save changes"));
  await screen.findByText("Both routes · Pay later");
  expect(client.patch).toHaveBeenCalledWith(root, {
    expected_revision: snapshot.revision,
    reason: "Collect later",
    changes: { admission_registration: value },
  });
});

it("keeps streams optional and requires explicit officer opt-in", async () => {
  const u = setupSettings();
  const value = { residence: "DAY", default_balance: "GENDER", allow_officer_intake: true };
  client.patch.mockResolvedValueOnce(
    wrapped({ revision: "9007199254740994", sections: { admission_intake: value } }),
  );
  await u.click(await screen.findByText("Enrollment configuration"));
  expect(screen.getByText(/Streams are optional/)).toBeTruthy();
  const grant = screen.getByLabelText("Enable admissions officer intake");
  expect(grant.checked).toBe(false);
  await u.click(grant);
  await u.selectOptions(screen.getByLabelText(/Residence for new/), "DAY");
  await u.selectOptions(screen.getByLabelText(/Automatic class placement/), "GENDER");
  await u.type(screen.getByLabelText("Reason for change"), "Day intake");
  await u.click(screen.getByText("Save changes"));
  await screen.findByText("Day · Gender balance");
  expect(client.patch).toHaveBeenCalledWith(root, {
    expected_revision: snapshot.revision,
    reason: "Day intake",
    changes: { admission_intake: value },
  });
});

it("saves school colors separately from division and profile settings", async () => {
  const u = setupSettings();
  const branding = { primary_color: "#882244", accent_color: "#D6A640" };
  client.patch.mockResolvedValueOnce(wrapped({ revision: "12", sections: { branding } }));
  await u.click(await screen.findByText("School colors"));
  fireEvent.change(screen.getByLabelText(/Primary color/), { target: { value: "#882244" } });
  await u.type(screen.getByLabelText("Reason for change"), "Uniform");
  await u.click(screen.getByText("Save changes"));
  await waitFor(() => expect(client.patch).toHaveBeenCalledWith(root, {
    expected_revision: snapshot.revision, changes: { branding }, reason: "Uniform",
  }));
});

it("requires confirmation for permanent adoption and preserves leading zeros and string revisions", async () => {
  const path = "/school/identity";
  const identity = { school: null, settings_revision: snapshot.revision, branding: { name: "Test Academy" } };
  const school = { slug: "test-academy", revision: "9007199254740997", nemis_code: "00001", country_code: "KE", status: "SETUP" };
  const u = setupSettings({ [path]: wrapped(identity) });
  client.post.mockResolvedValueOnce(wrapped({ ...identity, school }));
  await u.click(await screen.findByRole("tab", { name: "School identity" }));
  await u.click(await screen.findByText("Register school identity"));
  await u.type(screen.getByLabelText("Permanent school slug"), school.slug);
  await u.type(screen.getByLabelText(/School NEMIS code/), "00001");
  await u.type(screen.getByLabelText("Reason for change"), "Launch");
  await u.click(screen.getByText("Register identity"));
  expect(client.post).not.toHaveBeenCalled();
  await u.click(screen.getByLabelText(/I confirm this installation/));
  await u.click(screen.getByText("Register identity"));
  await screen.findByText("00001");
  expect(client.post).toHaveBeenCalledWith(path, {
    slug: school.slug, nemis_code: "00001", expected_settings_revision: snapshot.revision, reason: "Launch",
  });
  client.patch.mockRejectedValueOnce({ status: 409, message: "School identity changed" });
  await u.click(screen.getByText("Edit NEMIS code"));
  await u.clear(screen.getByLabelText(/School NEMIS code/));
  await u.type(screen.getByLabelText("Reason for change"), "Correction");
  await u.click(screen.getByText("Save code"));
  await screen.findByText("School identity changed");
  expect(screen.getByText("Save code").disabled).toBe(true);
  expect(client.patch).toHaveBeenCalledWith(path, {
    expected_revision: school.revision, reason: "Correction", nemis_code: null,
  });
});

it("signs out everywhere only after confirmation and server success", async () => {
  authApi.logoutAll = vi.fn().mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue({message:"Done"});
  const u = mount(<Account />);
  await u.click(screen.getByText("Sign out on all devices"));
  expect(authApi.logoutAll).not.toHaveBeenCalled();
  await u.click(screen.getByText("Confirm sign-out"));
  await screen.findByText("Unavailable");
  expect(useAuth().logout).not.toHaveBeenCalled();
  await u.click(screen.getByText("Confirm sign-out"));
  await waitFor(() => expect(useAuth().logout).toHaveBeenCalledOnce());
});

it("requires a reason and uses the linked account for forced sign-out", async () => {
  authApi.forceLogout = vi.fn().mockResolvedValue({message:"Done"});
  useAuth.mockReturnValue({...useAuth(),access:{school_permissions:["access.manage"]}});
  const u = mount(<UserManagement />);
  await u.click(await screen.findByText("Force sign-out"));
  expect(screen.getByText("Confirm sign-out").disabled).toBe(true);
  await u.type(screen.getByLabelText("Reason for sign-out"),"  Lost phone  ");
  await u.click(screen.getByText("Confirm sign-out"));
  await waitFor(() => expect(authApi.forceLogout).toHaveBeenCalledWith("account","Lost phone"));
  expect(useAuth().logout).not.toHaveBeenCalled();
});

it("validates password length and UTF-8 byte limits before submitting", async () => {
  const u = mount(<Account />);
  await u.click(screen.getByText("Change password"));
  fireEvent.change(screen.getByLabelText("Current password"),{target:{value:"Example123"}});
  for (const [value, error] of [["Short123","At least 12 characters"],["Ab1"+"é".repeat(35),"Maximum 72 UTF-8 bytes"]]) {
    for (const label of ["New password","Confirm new password"])
      fireEvent.change(screen.getByLabelText(label),{target:{value}});
    await u.click(screen.getByText("Update password"));
    await screen.findByText(error);
  }
  expect(authApi.changePassword).not.toHaveBeenCalled();
  expect(useAuth().logout).not.toHaveBeenCalled();
});

it("guides an administrator through saved setup without writing when browsing steps", async () => {
  client.get.mockImplementation(async url => {
    if (url === "/school/settings") return {data:{data:{revision:"1",sections:{
      profile:{name:"Demo East"},localization:{currency:"KES",timezone:"Africa/Nairobi"},
    }}}};
    if (url === "/school/identity") return {data:{data:{school:{nemis_code:"S123"},settings_revision:"1",branding:{name:"Demo East"}}}};
    if (url === "/school/onboarding") return {data:{data:setupState}};
    if (url === "/academic/years") return page({id:"y",name:"2027"});
    if (url === "/academic/years/y/terms") return page({name:"Term One",starts_on:"2027-01-05",ends_on:"2027-04-02"});
    return page(learner);
  });
  const user = mount(<SchoolOnboarding />);
  expect(await screen.findByText("Welcome to Demo East")).toBeTruthy();
  await user.click(screen.getByText("Next · Identity"));
  expect(await screen.findByText("S123")).toBeTruthy();
  await user.click(screen.getByText("Next · Calendar"));
  expect(await screen.findByRole("button",{name:"Terms"})).toBeTruthy();
  await user.click(screen.getByText("Next · Payments"));
  expect(await screen.findByText("Prepare fee collection")).toBeTruthy();
  await user.click(screen.getByText("Next · Review"));
  expect(await screen.findByText(/Term One · 2027-01-05/)).toBeTruthy();
  expect(client.patch).not.toHaveBeenCalled();
  expect(client.post).not.toHaveBeenCalled();
});

const activeTerm={id:"t",name:"Term One",starts_on:"2027-01-05",ends_on:"2027-04-02"};
const setupState={school:{status:"SETUP",revision:"9007199254740993"},settings_revision:"1",checks:{active_term:true},
  ready:true,year:{id:"y",name:"2027"},term:activeTerm,active_terms:[activeTerm],mpesa:{environment:"sandbox",server_configured:true}};
it("confirms the selected term with exact revisions and only sends public merchant fields",async()=>{
  let state=setupState;
  client.get.mockImplementation(async url=>({data:{data:url==="/school/onboarding"?state:{revision:"1",sections:{}}}}));
  client.put.mockResolvedValue({data:{data:{}}});
  client.post.mockImplementation(async()=>{state={...state,completed:true};return {data:{data:state}};});
  const user=mount(<SchoolOnboarding/>);
  await user.click(await screen.findByText("Payments"));
  await user.selectOptions(await screen.findByLabelText("Collection method"),"TILL");
  await user.type(screen.getByLabelText("Till number"),"123456");
  await user.click(screen.getByText("Save M-Pesa settings"));
  await screen.findByText("Changes saved.");
  expect(client.put).toHaveBeenCalledWith("/school/onboarding/mpesa",{expected_revision:setupState.school.revision,choice:{mode:"TILL",number:"123456",environment:"sandbox"}});
  await user.click(screen.getByText("Next · Review"));
  await user.click(await screen.findByText("Complete school setup"));
  expect(client.post).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByText("Complete school setup"));
  await screen.findByText("Setup completed");
  expect(client.post).toHaveBeenCalledWith("/school/onboarding/complete",{expected_revision:setupState.school.revision,expected_settings_revision:"1",year_id:"y",term_id:"t",starts_on:activeTerm.starts_on,ends_on:activeTerm.ends_on});
});

it("rejects oversized logos locally and submits the raw PNG only after preview", async () => {
  client.get.mockImplementation(async url=>({data:{data:url==="/school/onboarding"?setupState:{revision:"1",sections:{}}}}));
  client.put.mockRejectedValueOnce({status:409,message:"School changed"});
  const user=mount(<SchoolOnboarding/>);
  const input=await screen.findByLabelText("Choose public logo");
  await user.upload(input,new File([new Uint8Array(524289)],"large.png",{type:"image/png"}));
  expect(screen.getByText("Choose a PNG up to 512 KiB.")).toBeTruthy();
  expect(client.put).not.toHaveBeenCalled();
  const create=URL.createObjectURL, revoke=URL.revokeObjectURL;
  URL.createObjectURL=()=> "blob:test";
  URL.revokeObjectURL=vi.fn();
  try {
    const file=new File(["png"],"logo.png",{type:"image/png"});
    await user.upload(input,file);
    expect(await screen.findByAltText("Logo preview")).toBeTruthy();
    await user.click(screen.getByText("Publish logo"));
    await screen.findByText("Reload setup");
    expect(client.put).toHaveBeenCalledWith("/school/onboarding/logo",file,{
      params:{expected_revision:setupState.school.revision},headers:{"Content-Type":"image/png"},
    });
  } finally { URL.createObjectURL=create; URL.revokeObjectURL=revoke; }
});

it("keeps optional gaps advisory and drills into single-class coverage",async()=>{
  const report={launch_ready:true,areas:[{area:"installation",required:true,ready:true,blockers:[]},{area:"finance",required:false,ready:false,blockers:["fee_plans"]}],
    defaulted_policies:["admission_intake"],coverage:{class_count:1,division_count:1,required_plans:1,missing_plans:1,grades:[
      {grade_id:"g",division_name:"Primary",grade_name:"Grade 4",class_count:1,periods:[{term_id:"t",term_name:"Term One",placement_date:"2027-01-05",plan_id:null,blockers:["missing_plan"],classes:[{class_id:"c",class_name:"Oak",available:true,offering_count:3}]}]}]}};
  client.get.mockImplementation(async url=>url==="/school/onboarding/readiness"?{data:{data:report}}:page(learner));
  const user=mount(<OperationalReadiness/>);
  await screen.findByText("Required checks passed");
  expect(screen.getByText("1 of 1 required areas ready")).toBeTruthy();
  await user.click(screen.getByText("Needs attention"));
  await user.click(screen.getByText(/Primary · Grade 4/));
  expect(screen.getByText("Oak")).toBeTruthy();
  expect(screen.getByText("Add a fee plan").getAttribute("href")).toBe("/settings/fee-plans");
});
it("resumes incomplete calendar setup and allows dismissal",async()=>{
  useAuth.mockReturnValue({user:{id:"multi"},role:"teacher",roles:["teacher","admin"]});
  client.get.mockImplementation(async url=>url==="/school/onboarding"?{data:{data:{school:{status:"SETUP"},completed:false,checks:{profile:true,localization:true,active_year:false}}}}:page(learner));
  const user=mount(<SetupResume/>);
  expect((await screen.findByText("Continue school setup")).getAttribute("href")).toBe("/settings/setup?step=calendar");
  await user.click(screen.getByText("Dismiss"));
  expect(screen.queryByText("Continue school setup")).toBeNull();
});
it("does not fetch administrator readiness for teachers",()=>{
  useAuth.mockReturnValue({user:{id:"t"},role:"teacher",roles:["teacher"]});
  mount(<><SetupResume/><OperationalReadiness/></>);
  expect(client.get.mock.calls.some(([path])=>path.startsWith("/school/onboarding"))).toBe(false);
});

it("shows empty divisions as guidance and refreshes merchant blockers without requiring finance", async () => {
  const id = "a15b6ddf-fc79-402a-a93c-f4c38d74cbee";
  let blocked = true;
  client.get.mockImplementation(async (url, options) => {
    if (url === "/academic/divisions") {
      if (options.params.page === 1) return { data: { data: [{id:"other"}], meta:{total_pages:2} } };
      return page({id, name:"Junior"});
    }
    if (url !== "/school/onboarding/readiness") return page(learner);
    return { data: { data: {
      launch_ready: !blocked,
      areas: [
        {area:"installation", required:true, ready:!blocked, blockers:blocked ? ["merchant"] : []},
        {area:"finance", required:false, ready:false, blockers:blocked ? ["merchant","fee_plans"] : ["fee_plans"]},
      ],
      defaulted_policies:[],
      coverage:{division_count:2, empty_divisions:[id], grades:[], class_count:0, required_plans:0, missing_plans:0},
    } } };
  });
  const user = mount(<OperationalReadiness />);
  expect((await screen.findByText("Manage grades for Junior")).getAttribute("href")).toBe("/academic-admin?section=grades&division="+id);
  expect(screen.getByText("Review M-Pesa configuration").getAttribute("href")).toBe("/settings/setup?step=payments");
  blocked = false;
  await user.click(screen.getByText("Refresh"));
  await screen.findByText("Required checks passed");
  await screen.findByText("Manage grades for Junior");
  expect(screen.queryByText("Review M-Pesa configuration")).toBeNull();
});

it("shows new blockers after setup completion for an administrator with a teacher primary role", async () => {
  useAuth.mockReturnValue({role:"teacher", roles:["teacher","admin"], user:{id:"mixed"}});
  const state = {...setupState, completed:true, ready:false, checks:{merchant:false}};
  client.get.mockImplementation(async url=>({data:{data:url==="/school/onboarding"?state:{revision:"1",sections:{}}}}));
  const user = mount(<SchoolOnboarding />);
  await user.click(await screen.findByText("Review"));
  await screen.findByText("Setup needs attention");
  expect(screen.queryByText("Complete school setup")).toBeNull();
  expect(screen.getByText(/Setup was completed earlier/)).toBeTruthy();
});
