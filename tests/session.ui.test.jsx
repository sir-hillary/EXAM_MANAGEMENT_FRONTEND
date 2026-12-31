import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "../src/context/AuthContext";
import ProtectedRoute from "../src/components/ProtectedRoute";
import client from "../src/api/client";
import { bindSession } from "../src/api/session";

const original = client.defaults.adapter;
afterEach(() => {
  cleanup();
  localStorage.clear();
  bindSession(undefined);
  client.defaults.adapter = original;
});

function Ledger() {
  const { user, role, roles } = useAuth();
  return <>
    <p>Private ledger</p>
    <output>{[user.role, role, ...roles].join("/")}</output>
    <input aria-label="Draft" />
  </>;
}

async function mount() {
  const cache = new QueryClient();
  localStorage.setItem("ems.session","first");
  client.defaults.adapter = async config => {
    const data = config.url === "/auth/me" ? {id:"a",role:"staff",roles:["staff"]} :
      {account_id:"a",identity_roles:["staff"],school_permissions:[],grants:[{permissions:["finance.read"]}]};
    return {config,status:200,data:{data,csrf_token:"memory-only"}};
  };
  render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={["/finance"]}>
    <AuthProvider><Routes>
      <Route element={<ProtectedRoute allowedRoles={["admin"]} permission="finance.read" />}>
        <Route path="/finance" element={<Ledger />}/>
      </Route>
      <Route path="/login" element={<p>Sign in again</p>}/>
      <Route path="/unauthorized" element={<p>No access</p>}/>
    </Routes></AuthProvider>
  </MemoryRouter></QueryClientProvider>);
  await screen.findByText("Private ledger");
  cache.setQueryData(["private"],"sensitive");
  return cache;
}

it("drops protected data and redirects on server session revocation", async () => {
  const cache = await mount();
  client.defaults.adapter = async config => {throw {config,response:{status:401,data:{error:"Expired"}}};};
  await act(async () => { await expect(client.get("/access/me")).rejects.toMatchObject({status:401}); });
  await screen.findByText("Sign in again");
  expect(cache.getQueryData(["private"])).toBeUndefined();
  expect(localStorage.getItem("ems.session")).toBeNull();
});

it("synchronizes sign-out from a different tab", async () => {
  const cache = await mount();
  localStorage.removeItem("ems.session");
  act(() => { window.dispatchEvent(new StorageEvent("storage",{key:"ems.session"})); });
  await screen.findByText("Sign in again");
  expect(cache.getQueryData(["private"])).toBeUndefined();
});

it("refreshes grants on denial and closes the route without signing out", async () => {
  const cache = await mount();
  client.defaults.adapter = async config => {
    if (config.url === "/access/me") return {config,status:200,data:{data:{account_id:"a",identity_roles:["staff"],school_permissions:[],grants:[]}}};
    throw {config,response:{status:403,data:{error:"Denied"}}};
  };
  await act(async () => { await expect(client.get("/school/finance/summary")).rejects.toMatchObject({status:403}); });
  await screen.findByText("No access");
  expect(cache.getQueryData(["private"])).toBeUndefined();
  expect(localStorage.getItem("ems.session")).toBe("first");
});

it("ignores a late 401 from a previous account", async () => {
  await mount();
  client.defaults.adapter = async config => {
    localStorage.setItem("ems.session","replacement");
    bindSession("replacement");
    throw {config,response:{status:401,data:{error:"Old token"}}};
  };
  await expect(client.get("/old")).rejects.toMatchObject({status:401});
  expect(localStorage.getItem("ems.session")).toBe("replacement");
});

it("restores only an in-memory proof and uses credentialed requests without bearer headers", async () => {
  localStorage.setItem("token", "old-bearer");
  await mount();
  expect(localStorage.getItem("token")).toBeNull();
  expect(JSON.stringify(localStorage)).not.toContain("memory-only");
  client.defaults.adapter = async config => {
    expect(config.withCredentials).toBe(true);
    expect(config.headers.Authorization).toBeUndefined();
    expect(config.headers["X-EMS-Client"]).toBe("browser");
    expect(config.headers["X-CSRF-Token"]).toBe("memory-only");
    return { config, status: 204, data: null };
  };
  await client.post("/auth/logout", {});
  await expect(client.get("https://other-school.example.invalid/")).rejects.toMatchObject({
    message: "Expected a relative API path",
  });
});

function serveAccess(changes) {
  const data = { account_id: "a", grants: [], school_permissions: [], identity_roles: ["staff"], ...changes };
  client.defaults.adapter = async config => ({config, status: 200, data: {data}});
}

async function refresh(cache) {
  await act(async () => { await cache.invalidateQueries({queryKey: ["my-access"]}); });
}

it("updates primary and secondary roles, clears sensitive state and keeps the current session", async () => {
  const cache = await mount();
  cache.setQueryData(["public-school-branding", "a"], "school");
  cache.getMutationCache().build(cache, {mutationKey:["payment"]});
  fireEvent.change(screen.getByLabelText("Draft"), {target:{value:"private"}});
  serveAccess({ identity_roles:["staff","admin"], school_permissions:["access.manage"] });
  await refresh(cache);
  await screen.findByText("admin/admin/admin/staff");
  expect(screen.getByLabelText("Draft").value).toBe("");
  expect(cache.getQueryData(["private"])).toBeUndefined();
  expect(cache.getMutationCache().getAll()).toHaveLength(0);
  expect(cache.getQueryData(["public-school-branding","a"])).toBe("school");
  cache.setQueryData(["admin-only"], "protected");
  serveAccess({ identity_roles:["parent","staff"] });
  await refresh(cache);
  await screen.findByText("No access");
  expect(cache.getQueryData(["admin-only"])).toBeUndefined();
  expect(localStorage.getItem("ems.session")).toBe("first");
});

it("preserves work on equivalent access but resets it when a grant changes scope", async () => {
  const cache = await mount();
  const finance = {permissions:["finance.read"]};
  const scoped = {role_code:"class_teacher", scope_id:"first", permissions:["results.readiness"]};
  serveAccess({grants:[finance, scoped]});
  await refresh(cache);
  await waitFor(() => expect(cache.getQueryData(["private"])).toBeUndefined());
  cache.setQueryData(["roster"], "private");
  fireEvent.change(screen.getByLabelText("Draft"), {target:{value:"draft"}});
  serveAccess({grants:[scoped, finance]});
  await refresh(cache);
  expect(cache.getQueryData(["roster"])).toBe("private");
  expect(screen.getByLabelText("Draft").value).toBe("draft");
  serveAccess({grants:[finance, {...scoped, scope_id:"second"}]});
  await refresh(cache);
  await waitFor(() => expect(screen.getByLabelText("Draft").value).toBe(""));
  expect(cache.getQueryData(["roster"])).toBeUndefined();
});

it("blocks stale responses after a permission change", async () => {
  const cache = await mount();
  let finish;
  client.defaults.adapter = config => new Promise(resolve => {
    finish = () => resolve({config, status:200, data:"private"});
  });
  const pending = client.get("/private");
  await waitFor(() => expect(finish).toBeTypeOf("function"));
  serveAccess({});
  await refresh(cache);
  finish();
  await expect(pending).rejects.toThrow("Session changed");
});

it("hides protected data on a failed refresh and lets the user retry", async () => {
  const cache = await mount();
  client.defaults.adapter = async () => { throw new Error("offline"); };
  await refresh(cache);
  const retry = await screen.findByRole("button", {name:"Try again"});
  expect(screen.queryByText("Private ledger")).toBeNull();
  expect(cache.getQueryData(["private"])).toBeUndefined();
  serveAccess({grants:[{permissions:["finance.read"]}]});
  fireEvent.click(retry);
  await screen.findByText("Private ledger");
});

it.each([{account_id:"b"},{identity_roles:[]},{identity_roles:["admin"]}])(
  "closes a mismatched or invalid identity %j", async changes => {
    const cache = await mount();
    serveAccess(changes);
    await refresh(cache);
    await screen.findByText("Sign in again");
    expect(cache.getQueryData(["private"])).toBeUndefined();
    expect(localStorage.getItem("ems.session")).toBeNull();
  },
);

it("honors a rate limit, discards protected data and automatically rechecks without signing out", async () => {
  const cache = await mount();
  // Simulate a timer firing one millisecond before the server deadline.
  // Advance scheduler time independently of the clock used for Retry-After.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  const start = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  const calls = [];
  client.defaults.adapter = async config => {
    calls.push(config.url);
    if (calls.length === 1) throw {config, response:{status:429, headers:{"retry-after":"1"},data:{}}};
    return {config, status:200, data:{data:{account_id:"a", identity_roles:["staff"],
      school_permissions:[], grants:[{permissions:["finance.read"]}]}}};
  };
  async function advance(ms) {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  }
  try {
    await refresh(cache);
    await advance(0);
    expect(screen.getByRole("button",{name:/Retrying in/}).disabled).toBe(true);
    expect(cache.getQueryData(["private"])).toBeUndefined();
    expect(screen.queryByText("Private ledger")).toBeNull();
    act(() => window.dispatchEvent(new Event("refresh-access")));
    clock.mockReturnValue(start + 999);
    await advance(1000);
    expect(calls).toEqual(["/access/me"]);
    expect(screen.queryByText("Private ledger")).toBeNull();
    clock.mockReturnValue(start + 1000);
    await advance(1);
    await advance(10);
    expect(calls).toEqual(["/access/me", "/access/me"]);
    expect(screen.getByText("Private ledger")).toBeTruthy();
    expect(cache.getQueryData(["private"])).toBeUndefined();
    expect(localStorage.getItem("ems.session")).toBe("first");
  } finally {
    clock.mockRestore();
    vi.useRealTimers();
  }
});

it("never replays a rate-limited write", async () => {
  await mount();
  let calls = 0;
  client.defaults.adapter = async config => {
    calls++;
    throw {config, response:{status:429,data:{}}};
  };
  const start = Date.now();
  const error = await client.post("/payments", {}).catch(e => e);
  expect(error.status).toBe(429);
  expect(error.retryAt).toBeGreaterThanOrEqual(start + 60000);
  expect(calls).toBe(1);
});
