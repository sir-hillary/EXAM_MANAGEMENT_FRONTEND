import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "../src/context/AuthContext";
import { navigationFor } from "../src/components/layout/navigation";
import client from "../src/api/client";
import UserManagement from "../src/features/settings/UserManagement";
import Readiness from "../src/features/results/Readiness";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api/client", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const exam = "72bcbc5d-105d-4530-9ec8-feee2284d354";
const classId = "30fa74c1-1176-4a98-b018-11d1f46c64a8";
const delegated = {
  grants: [{ role_code: "class_teacher", scope_id: classId, permissions: ["results.readiness"] }],
};
const mount = (child, path) => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path || "/readiness?examinationId=" + exam + "&classId=" + classId]}>
        {child}
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
};
const ok = (data, total_pages = 1) => ({
  data: { data, meta: { page: 1, total: data.length, total_pages } },
});
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  useAuth.mockReturnValue({ user: { id: "admin" }, access: { school_permissions: ["access.manage"] } });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("grants a later-page class using the linked account and revokes with a reason", async () => {
  let history = [];
  const path = "/access/accounts/login/grants";
  client.get.mockImplementation(async (url, { params } = {}) => {
    if (url === "/teaching/teachers")
      return ok([
        { id: "profile", user_account_id: "login", first_name: "Alice", last_name: "Kamau", is_active: true },
      ]);
    if (url === "/access/roles")
      return ok([{ role_code: "class_teacher", scope: "class", permissions: ["results.readiness"] }]);
    if (url === "/academic/classes")
      return params.page === 1
        ? ok([{ id: "old", name: "Inactive", is_active: false }], 2)
        : ok([{ id: classId, name: "Grade 7", is_active: true }], 2);
    if (url === path) return ok(history);
    return ok([]);
  });
  client.post.mockImplementation(async (url, body) => {
    history =
      url === path
        ? [{ ...body, id: "grant", grant_reason: body.reason, granted_at: "2027-01-01" }]
        : [{ ...history[0], revoked_at: "2027-02-01", revoke_reason: body.reason }];
    return ok(history[0]);
  });
  const u = mount(<UserManagement />);
  await u.click(screen.getByText("Staff access"));
  await u.click(await screen.findByText("Alice Kamau"));
  await waitFor(() => expect(screen.getByText("Grant responsibility").disabled).toBe(false));
  await u.click(screen.getByText("Grant responsibility"));
  await u.selectOptions(screen.getByLabelText("Responsibility"), "class_teacher");
  await screen.findByText("Grade 7");
  expect(screen.queryByText("Inactive")).toBeNull();
  await u.selectOptions(screen.getByLabelText("Class"), classId);
  expect(screen.getByText("Confirm grant").disabled).toBe(true);
  await u.type(screen.getByLabelText("Reason"), "  Class lead  ");
  await u.click(screen.getByText("Confirm grant"));
  await screen.findByText("Responsibility granted.");
  expect(client.post).toHaveBeenCalledWith(path, {
    role_code: "class_teacher",
    scope_id: classId,
    reason: "Class lead",
  });
  await u.click(screen.getByText("Revoke"));
  await u.type(screen.getByLabelText("Reason"), "Handover");
  await u.click(screen.getByText("Confirm revocation"));
  await screen.findByText("Responsibility revoked.");
  expect(client.post).toHaveBeenLastCalledWith(path + "/grant/revoke", { reason: "Handover" });
});
it("keeps the existing directory when permission discovery fails", async () => {
  useAuth.mockReturnValue({ user: { id: "a" }, accessQuery: { isError: true } });
  client.get.mockResolvedValue(ok([]));
  mount(<UserManagement />);
  expect(screen.queryByText("Staff access")).toBeNull();
  expect(screen.getByText("Learners")).toBeTruthy();
});
it("shows delegated navigation and read-only checks without administrator actions", async () => {
  useAuth.mockReturnValue({ user: { id: "t" }, access: delegated });
  client.get.mockResolvedValue(ok([{ code: "EMPTY_ROSTER" }]));
  mount(<Readiness />);
  expect(await screen.findByText("EMPTY ROSTER")).toBeTruthy();
  expect(screen.queryByText("Calculate subjects")).toBeNull();
  expect(client.get).toHaveBeenCalledWith(
    "/results/examinations/" + exam + "/classes/" + classId + "/readiness",
  );
  const paths = (access) => navigationFor("teacher", [], access).flatMap((s) => s.items.map((i) => i.to));
  expect(paths(delegated)).toContain("/readiness");
  expect(paths(delegated)).not.toContain("/users");
  expect(paths(null)).not.toContain("/readiness");
});
it("does not request readiness outside an explicit class grant", () => {
  useAuth.mockReturnValue({
    user: { id: "t" },
    access: { grants: [{ ...delegated.grants[0], scope_id: "other" }] },
  });
  mount(<Readiness />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(client.get).not.toHaveBeenCalled();
});

it("opens only local readiness links and ignores extra fields", async () => {
  useAuth.mockReturnValue({ user: { id: "t" }, access: delegated });
  client.get.mockResolvedValue(ok([{ code: "EMPTY_ROSTER" }]));
  const u = mount(<Readiness />, "/readiness");
  const field = screen.getByLabelText("Readiness link");
  const path = "/readiness?examinationId=" + exam + "&classId=" + classId + "&role=admin";
  await u.click(field);
  await u.paste("https://other.invalid" + path);
  await u.click(screen.getByText("Open readiness"));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(client.get).not.toHaveBeenCalled();
  await u.clear(field);
  await u.paste(window.location.origin + path);
  await u.click(screen.getByText("Open readiness"));
  expect(await screen.findByText("EMPTY ROSTER")).toBeTruthy();
});

it("combines live staff duties and drops revoked and scoped finance access", () => {
  const grants = [
    {permissions:["hr.read"]},
    {permissions:["finance.read"],scope_id:classId},
    {permissions:["payroll.prepare"],revoked_at:"2027-01-01"},
  ];
  const paths = () => navigationFor("staff", ["staff"], {grants}).flatMap(s=>s.items.map(i=>i.to));
  expect(paths()).toEqual(["/dashboard","/hr","/account"]);
  grants.push({permissions:["finance.read"]});
  expect(paths()).toContain("/finance");
  expect(paths()).not.toContain("/users");
});

it("prepares one non-teaching invitation with two duties and a separate code", async () => {
  client.get.mockImplementation(async url => {
    if (url==="/hr/staff") return ok([{id:"clerk",first_name:"Jane",last_name:"Kamau",email:"j@example.org"}]);
    if (url==="/access/staff/clerk/status") return ok({employment_id:"appointment",access_approved:true,user_account_id:null});
    if (url==="/access/roles") return ok(["principal","accountant"].map(role_code=>({role_code,scope:"school",permissions:[]})));
    return ok([]);
  });
  client.post.mockResolvedValue(ok({kind:"activate",name:"Jane",token:"a".repeat(43),code:"98765432",expires_at:new Date(Date.now()+600000).toISOString()}));
  const u=mount(<UserManagement />);
  await u.click(screen.getByText("Staff access"));
  await u.click(screen.getByText("HR directory"));
  await u.click(await screen.findByText("Jane Kamau"));
  for (const code of ["principal","accountant"]) {
    await waitFor(()=>expect(screen.getByText("Add responsibility").disabled).toBe(false));
    await u.click(screen.getByText("Add responsibility"));
    await u.selectOptions(screen.getByLabelText("Responsibility"),code);
    await u.type(screen.getByLabelText("Reason"),"Assigned");
    await u.click(screen.getByText("Add to invitation"));
  }
  await u.click(screen.getByText("Review invitation"));
  await u.click(screen.getByText("Prepare 1 private link"));
  expect(client.post).toHaveBeenCalledWith("/auth/staff-invitations",{staff_id:"clerk",responsibilities:[
    {role_code:"principal",reason:"Assigned"},{role_code:"accountant",reason:"Assigned"}]});
  const text = new URL(screen.getByText("Share via WhatsApp").href).searchParams.get("text");
  expect(text).toContain("/activate-staff#token=");
  expect(text).not.toContain("98765432");
});

it("binds employment review to the observed appointment and account", async () => {
  const path = "/access/staff/clerk";
  client.get.mockImplementation(async url => {
    if (url==="/hr/staff") return ok([{id:"clerk",first_name:"Jane",last_name:"Kamau"}]);
    if (url===path+"/status") return ok({staff_id:"clerk",employment_id:"appointment",access_approved:false,user_account_id:"login",account_active:true});
    if (url.endsWith("/login-email")) return ok({account_id:"login",email:"old@example.org",is_active:true});
    return ok([]);
  });
  client.post.mockResolvedValue(ok({}));
  const u=mount(<UserManagement />);
  await u.click(screen.getByText("Staff access"));
  await u.click(screen.getByText("HR directory"));
  await u.click(await screen.findByText("Jane Kamau"));
  await u.click(await screen.findByText("Reinstate access"));
  await u.type(screen.getByLabelText("Reason"),"Returning staff");
  await u.click(screen.getByText("Confirm change"));
  await waitFor(()=>expect(client.post).toHaveBeenCalledWith(path+"/review",{
    employment_id:"appointment",expected_account_id:"login",action:"REINSTATE",reason:"Returning staff"
  }));
  await u.click(await screen.findByText("Change login email"));
  await u.type(screen.getByLabelText("New login email"),"new@example.org");
  await u.type(screen.getByLabelText("Confirm login email"),"new@example.org");
  await u.type(screen.getByLabelText("Reason"),"Address change");
  await u.click(screen.getByLabelText(/I verified/));
  await u.click(screen.getByText("Confirm change"));
  await waitFor(()=>expect(client.post).toHaveBeenCalledWith("/access/accounts/login/login-email",{
    expected_email:"old@example.org",new_email:"new@example.org",confirm_email:"new@example.org",
    identity_verified:true,reason:"Address change"
  }));
});
