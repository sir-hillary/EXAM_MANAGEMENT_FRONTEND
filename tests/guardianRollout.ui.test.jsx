import { it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { Guardians } from "../src/features/school/Guardians";
import { ActivateTeacher } from "../src/features/teaching/TeacherInvitations";
import client from "../src/api/client";

vi.mock("../src/context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "operator" }, role: "admin" }),
}));
vi.mock("../src/api/client", () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
const base = "/auth/guardian-invitations";
const term = { id: "t", name: "First", starts_on: "2030-01-01", ends_on: "2030-04-01" };
const state = {
  phase: "PILOT",
  revision: "3",
  calendar_confirmed: true,
  term_id: "t",
  active_terms: [term],
  counts: { linked: 8, pending: 2, missing_email: 1 },
};
const contact = {
  id: "a",
  first_name: "Alice",
  last_name: "Test",
  email: "alice@example.org",
  phone: "+254712345678",
  is_active: true,
};
const another = { ...contact, id: "b", first_name: "Beth", email: "beth@example.org", phone: null };
const row = {
  guardian_id: "a",
  name: "Alice Test",
  learners: [
    {
      id: "s",
      admission_number: "001",
      active: true,
      invoices: 1,
      invoice_due: "12550",
      entry_id: "e",
      balance_type: "ZERO",
      remaining: 0,
    },
  ],
};
const report = { term, phase: "PILOT", valid: true, preview_hash: "digest", rows: [row] };
const item = {
  invitation_version: "a".repeat(64),
  guardian_id: "a",
  name: row.name,
  code: "01234567",
  token: "x".repeat(43),
  expires_at: new Date(Date.now() + 1800000).toISOString(),
};
const result = (data) => ({ data: { data } });
const click = (text) => fireEvent.click(screen.getByText(text));
const input = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});
const statusRow = (id = "a") => ({
  guardian_id: id,
  invitation_version: id.repeat(64),
  shareable: true,
  expires_at: item.expires_at,
});
const snapshot = (rows) =>
  result({ phase: state.phase, revision: state.revision, calendar_confirmed: true, rows });
function mount(initial = state, admin = true, fresh = contact) {
  const cache = new QueryClient();
  client.post.mockImplementation(async (url, body) => {
    if (url === base + "/status") return snapshot(body.guardian_ids.map(statusRow).reverse());
    throw Error("Unexpected request " + url);
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  client.get.mockImplementation(async (url) => {
    if (url === base) return result(initial);
    if (url.includes("/school/guardians?")) return result({ guardians: [contact, another] });
    if (url.startsWith("/identity/guardians/")) return result(url.endsWith("a") ? fresh : another);
    throw Error(url);
  });
  render(
    <QueryClientProvider client={cache}>
      <Guardians admin={admin} />
    </QueryClientProvider>,
  );
  if (admin) click("Parent rollout");
  return cache;
}
async function select(second = false) {
  await screen.findByText("Select guardians");
  input("Search guardians by name, phone or email", "Test");
  fireEvent.click(await screen.findByText("Alice Test"));
  if (second) click("Beth Test");
  click("Review selected families");
}
it("keeps rollout tools out of delegated admissions", () => {
  mount(state, false);
  expect(screen.queryByText("Parent rollout")).toBeNull();
  expect(client.get).not.toHaveBeenCalled();
});
it("starts from paused with confirmed dates and the latest revision", async () => {
  const initial = { ...state, phase: "PAUSED", term_id: null, calendar_confirmed: false };
  mount(initial);
  await screen.findByText("PAUSED");
  expect(screen.queryByText("Select guardians")).toBeNull();
  input("Active term", "t");
  click("Start pilot");
  expect(client.put).not.toHaveBeenCalled();
  click(/I verified the term/);
  client.put.mockResolvedValue(result(state));
  click("Start pilot");
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith(base + "/rollout", {
      phase: "PILOT",
      expected_revision: "3",
      dates_verified: true,
      term_id: "t",
      starts_on: term.starts_on,
      ends_on: term.ends_on,
    }),
  );
});
it("requires all reviews, matches out-of-order links by ID and keeps codes out of WhatsApp", async () => {
  const cache = mount();
  const open = vi.spyOn(window, "open").mockImplementation(() => null);
  client.post
    .mockResolvedValueOnce(
      result({ ...report, rows: [{ ...row, guardian_id: "b", name: "Beth Test" }, row] }),
    )
    .mockResolvedValueOnce(
      result({
        invitations: [
          {
            ...item,
            guardian_id: "b",
            invitation_version: "b".repeat(64),
            token: "y".repeat(43),
            name: "Beth Test",
          },
          item,
        ],
      }),
    );
  await select(true);
  await screen.findByText("Verify families");
  expect(screen.getAllByText(/KES 125.50/)).toHaveLength(2);
  click("Issue private invitations");
  expect(client.post).toHaveBeenCalledTimes(1);
  screen.getAllByRole("checkbox").forEach((el) => fireEvent.click(el));
  click("Issue private invitations");
  await screen.findByText("Private invitations");
  await screen.findByText("Share via WhatsApp");
  expect(client.post).toHaveBeenNthCalledWith(2, base, {
    guardian_ids: ["a", "b"],
    preview_hash: "digest",
    balances_verified: true,
    contacts_verified: true,
    confirm: true,
  });
  expect(open).not.toHaveBeenCalled();
  click("Share via WhatsApp");
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  const url = new URL(open.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe("https://wa.me/254712345678");
  expect(url.searchParams.get("text")).toContain("/activate-guardian#token=" + item.token);
  expect(url.searchParams.get("text")).not.toMatch(/01234567|Alice|001|KES|@/);
  expect(JSON.stringify(cache.getQueriesData({}))).not.toContain(item.token);
  expect(localStorage.getItem("guardian")).toBeNull();
  client.delete.mockResolvedValue({});
  fireEvent.click(screen.getAllByText("Revoke invitation")[1]);
  await waitFor(() =>
    expect(client.delete).toHaveBeenCalledWith(base + "/a", {
      params: { expected_version: item.invitation_version },
    }),
  );
  await screen.findByText("Pending invitation cleared.");
  expect(screen.queryByText("Share via WhatsApp")).toBeNull();
});
it("stops a contact that changed between selection and preview", async () => {
  mount(state, true, { ...contact, phone: "+254711222333" });
  client.post.mockResolvedValueOnce(result(report));
  await select();
  await screen.findByText(/contact changed/);
  expect(screen.queryByText("Issue private invitations")).toBeNull();
});
it("displays a blocked family without opening issue controls", async () => {
  mount();
  client.post.mockResolvedValueOnce(
    result({
      ...report,
      valid: false,
      preview_hash: null,
      rows: [{ ...row, blocker: "NO_ACTIVE_VERIFIED_LEARNER", learners: [] }],
    }),
  );
  await select();
  await screen.findByText(/Verify a relationship/);
  expect(screen.queryByText("Issue private invitations")).toBeNull();
});
it("clears the token, checks both passwords, activates once and leaves login explicit", async () => {
  window.history.replaceState(null, "", "/activate-guardian#token=" + item.token);
  render(
    <MemoryRouter>
      <ActivateTeacher guardian />
    </MemoryRouter>,
  );
  expect(location.hash).toBe("");
  expect(client.post).not.toHaveBeenCalled();
  input("Guardian email", contact.email);
  input("Activation code", item.code);
  input("New password", "SchoolTest1234");
  input("Confirm password", "Different1234");
  click("Activate account");
  await screen.findByText("Passwords must match.");
  input("Confirm password", "SchoolTest1234");
  client.post.mockResolvedValue({});
  click("Activate account");
  await screen.findByText(/Account activated/);
  expect(client.post).toHaveBeenCalledExactlyOnceWith(base + "/accept", {
    token: item.token,
    code: item.code,
    email: contact.email,
    password: "SchoolTest1234",
  });
  expect(screen.getByText("Go to sign in").getAttribute("href")).toBe("/login");
});
it("requires a fresh pilot after calendar changes", async () => {
  mount({ ...state, phase: "OPEN", calendar_confirmed: false });
  await screen.findByText(/calendar changed/);
  expect(screen.queryByText("Select guardians")).toBeNull();
  expect(screen.getByText("Start pilot")).toBeTruthy();
});
it("discards stale reviews without retrying a write", async () => {
  mount();
  client.post
    .mockResolvedValueOnce(result(report))
    .mockRejectedValueOnce(Object.assign(Error("Review expired"), { status: 409 }));
  await select();
  await screen.findByText("Verify families");
  screen.getAllByRole("checkbox").forEach((el) => fireEvent.click(el));
  click("Issue private invitations");
  await screen.findByText("Review expired");
  expect(screen.queryByText("Issue private invitations")).toBeNull();
  expect(client.post).toHaveBeenCalledTimes(2);
});
it("hides expired secrets and disables delivery", async () => {
  mount();
  client.post
    .mockResolvedValueOnce(result(report))
    .mockResolvedValueOnce(result({ invitations: [{ ...item, expires_at: "2000-01-01T00:00:00Z" }] }));
  await select();
  await screen.findByText("Verify families");
  screen.getAllByRole("checkbox").forEach((el) => fireEvent.click(el));
  click("Issue private invitations");
  await screen.findByText(/Expired or changed/);
  expect(screen.queryByText(item.code)).toBeNull();
  expect(screen.queryByText("Share via WhatsApp")).toBeNull();
  expect(screen.queryByText("Copy link")).toBeNull();
});

async function prepareIssue() {
  const cache = mount();
  client.post.mockResolvedValueOnce(result(report)).mockResolvedValueOnce(result({ invitations: [item] }));
  await select();
  await screen.findByText("Verify families");
  screen.getAllByRole("checkbox").forEach((el) => fireEvent.click(el));
  return cache;
}

it("retains the one-time batch through a failed post-issue status check without replay", async () => {
  const cache = await prepareIssue();
  client.get.mockRejectedValueOnce({ status: 503 });
  click("Issue private invitations");
  await screen.findByText(/Rollout status unavailable/);
  expect(screen.queryByText(item.code)).toBeNull();
  expect(screen.queryByText("Share via WhatsApp")).toBeNull();
  click("Refresh status");
  await screen.findByText("Share via WhatsApp");
  expect(screen.queryByText(item.code)).toBeNull();
  click("Show separate code");
  await screen.findByText(item.code);
  expect(client.post.mock.calls.filter(([url]) => url === base)).toHaveLength(1);
  expect(JSON.stringify(cache.getQueriesData({}))).not.toContain(item.token);
});

it("counts each family once, reports attempts, and restores progress after a network interruption", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const writeText = vi.fn().mockResolvedValue(undefined);
  const old = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    await prepareIssue();
    click("Issue private invitations");
    await screen.findByText("Share via WhatsApp");
    click("Share via WhatsApp");
    await screen.findByText("WhatsApp sharing attempted");
    click("Share via WhatsApp");
    await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
    expect(screen.getByText("WhatsApp sharing attempted")).toBeTruthy();
    expect(screen.queryByText("Link copied")).toBeNull();
    click("Copy link");
    await screen.findByText("Link copied");
    expect(writeText).toHaveBeenCalledWith(location.origin + "/activate-guardian#token=" + item.token);
    client.get.mockRejectedValueOnce(new Error("Offline"));
    click("Refresh status");
    await screen.findByText(/Rollout status unavailable/);
    click("Refresh status");
    await screen.findByText("Link copied");
    expect(screen.getByText("WhatsApp sharing attempted")).toBeTruthy();
    expect(screen.getByText(/1 of 1 with sharing activity/)).toBeTruthy();
    expect(open).toHaveBeenCalledTimes(2);
  } finally {
    if (old) Object.defineProperty(navigator, "clipboard", old);
    else delete navigator.clipboard;
  }
});

it("discards the private batch on denied access even if a subsequent read succeeds", async () => {
  await prepareIssue();
  click("Issue private invitations");
  await screen.findByText("Share via WhatsApp");
  client.get.mockRejectedValueOnce({ status: 403, message: "Access denied" });
  click("Refresh status");
  await screen.findByText("Access denied");
  expect(screen.queryByText(item.code)).toBeNull();
  click("Retry");
  await screen.findByText("Select guardians");
  expect(screen.queryByText(item.code)).toBeNull();
});

it("honors the server cooldown and discards links when rollout changes during recovery", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now());
  await prepareIssue();
  client.get.mockRejectedValueOnce({ status: 429, retryAt: Date.now() + 30000 });
  click("Issue private invitations");
  await screen.findByText(/Rollout status unavailable/);
  const retry = await screen.findByText(/Retry in /);
  expect(retry.disabled).toBe(true);
  now.mockReturnValue(Date.now() + 31000);
  await screen.findByText("Refresh status", {}, { timeout: 3000 });
  client.get.mockResolvedValueOnce(
    result({ ...state, revision: "4", phase: "PAUSED", calendar_confirmed: false }),
  );
  click("Refresh status");
  await screen.findByText("PAUSED");
  expect(screen.queryByText(item.code)).toBeNull();
  expect(client.post.mock.calls.filter(([url]) => url === base)).toHaveLength(1);
});

it("keeps activation inputs through a conflict and an uncertain response until a manual retry", async () => {
  window.history.replaceState(null, "", "/activate-guardian#token=" + item.token);
  render(
    <MemoryRouter>
      <ActivateTeacher guardian />
    </MemoryRouter>,
  );
  input("Guardian email", contact.email);
  input("Activation code", item.code);
  input("New password", "SchoolTest1234");
  input("Confirm password", "SchoolTest1234");
  client.post
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({});
  click("Activate account");
  await screen.findByText(/Activation is temporarily busy/);
  expect(client.post).toHaveBeenCalledTimes(1);
  click("Activate account");
  await screen.findByText(/Activation could not be confirmed/);
  expect(client.post).toHaveBeenCalledTimes(2);
  expect(location.hash).toBe("");
  click("Activate account");
  await screen.findByText(/Account activated/);
  expect(client.post.mock.calls[2]).toEqual(client.post.mock.calls[0]);
});

it("withdraws a link from delivery when revocation cannot be confirmed", async () => {
  await prepareIssue();
  click("Issue private invitations");
  await screen.findByText("Share via WhatsApp");
  client.delete.mockRejectedValueOnce(new Error("Offline"));
  click("Revoke invitation");
  await screen.findByText(/Revocation unconfirmed/);
  expect(screen.queryByText(item.code)).toBeNull();
  expect(screen.queryByText("Share via WhatsApp")).toBeNull();
  expect(client.delete).toHaveBeenCalledTimes(1);
});

it.each(["Share via WhatsApp", "Copy link", "Show separate code"])(
  "blocks %s when another admin replaces a link",
  async (action) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await prepareIssue();
    click("Issue private invitations");
    await screen.findByText(action);
    client.post.mockResolvedValueOnce(snapshot([{ ...statusRow(), invitation_version: "c".repeat(64) }]));
    click(action);
    await screen.findByText(/Expired or changed/);
    expect(screen.queryByText(item.code)).toBeNull();
    expect(open).not.toHaveBeenCalled();
    expect(client.delete).not.toHaveBeenCalled();
  },
);
it("discards an ineligible link on return to the tab", async () => {
  await prepareIssue();
  click("Issue private invitations");
  await screen.findByText("Show separate code");
  click("Show separate code");
  await screen.findByText(item.code);
  client.post.mockResolvedValueOnce(snapshot([{ ...statusRow(), shareable: false }]));
  fireEvent.focus(window);
  await screen.findByText(/Expired or changed/);
  expect(screen.queryByText(item.code)).toBeNull();
});
it("keeps links hidden on status failure and does not replay a sharing attempt", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  await prepareIssue();
  click("Issue private invitations");
  await screen.findByText("Share via WhatsApp");
  client.post.mockRejectedValueOnce({ status: 503 });
  click("Share via WhatsApp");
  await screen.findByText("Retry verification");
  expect(screen.queryByText("Copy link")).toBeNull();
  click("Retry verification");
  await screen.findByText("Share via WhatsApp");
  expect(open).not.toHaveBeenCalled();
});
it("checks the directory version before confirmation and never retries a competing revoke", async () => {
  mount();
  await screen.findByText("Select guardians");
  input("Search guardians by name, phone or email", "Test");
  fireEvent.click(await screen.findByText("Alice Test"));
  client.delete.mockRejectedValueOnce({ status: 409 });
  click("Revoke pending link");
  await screen.findByText(/Invitation changed/);
  expect(client.post).toHaveBeenCalledExactlyOnceWith(base + "/status", { guardian_ids: ["a"] });
  expect(client.post.mock.invocationCallOrder[0]).toBeLessThan(window.confirm.mock.invocationCallOrder[0]);
  expect(client.delete).toHaveBeenCalledExactlyOnceWith(base + "/a", {
    params: { expected_version: item.invitation_version },
  });
});
it("does not confirm or delete a directory entry without a current version", async () => {
  mount();
  await screen.findByText("Select guardians");
  input("Search guardians by name, phone or email", "Test");
  fireEvent.click(await screen.findByText("Alice Test"));
  client.post.mockResolvedValueOnce(
    snapshot([{ guardian_id: "a", invitation_version: null, expires_at: null, shareable: false }]),
  );
  click("Revoke pending link");
  await screen.findByText(/No pending invitation/);
  expect(window.confirm).not.toHaveBeenCalled();
  expect(client.delete).not.toHaveBeenCalled();
});

it("clears the displayed secret after a stale revoke without retrying against the replacement", async () => {
  await prepareIssue();
  click("Issue private invitations");
  await screen.findByText("Revoke invitation");
  client.delete.mockRejectedValueOnce({ status: 409 });
  click("Revoke invitation");
  await screen.findByText(/Invitation changed/);
  expect(client.delete).toHaveBeenCalledExactlyOnceWith(base + "/a", {
    params: { expected_version: item.invitation_version },
  });
  expect(screen.queryByText("Show separate code")).toBeNull();
});

it("retains other families when only one invitation was replaced", async () => {
  mount();
  client.post
    .mockResolvedValueOnce(
      result({ ...report, rows: [row, { ...row, guardian_id: "b", name: "Beth Test" }] }),
    )
    .mockResolvedValueOnce(
      result({
        invitations: [
          item,
          { ...item, guardian_id: "b", name: "Beth Test", invitation_version: "b".repeat(64) },
        ],
      }),
    )
    .mockResolvedValueOnce(
      snapshot([statusRow("b"), { ...statusRow(), invitation_version: "c".repeat(64) }]),
    );
  await select(true);
  await screen.findByText("Verify families");
  screen.getAllByRole("checkbox").forEach((el) => fireEvent.click(el));
  click("Issue private invitations");
  await screen.findByText(/Expired or changed/);
  await screen.findByText("Beth Test");
  expect(screen.queryByText("Alice Test")).toBeNull();
  expect(screen.getAllByText("Copy link")).toHaveLength(1);
});
