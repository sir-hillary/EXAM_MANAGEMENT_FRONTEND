import { whatsappLink } from "../src/features/teaching/invitationLinks";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ActivateTeacher, TeacherInvitations } from "../src/features/teaching/TeacherInvitations";
import client from "../src/api/client";
vi.mock("../src/api/client", () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});
const item = {
  kind: "activate",
  teacher_id: "one",
  name: "Dev Teacher",
  code: "01234567",
  token: "x".repeat(43),
  expires_at: new Date(Date.now() + 1800000).toISOString(),
};
it("keeps the separate code and personal details out of the WhatsApp message", () => {
  const text = new URL(whatsappLink(item)).searchParams.get("text");
  expect(text).toContain("/activate-teacher#" + item.token);
  expect(text).not.toContain(item.code);
  expect(text).not.toContain(item.name);
  expect(new URL(whatsappLink({ kind: "login" })).searchParams.get("text")).toContain("/login");
});
it("prepares separate links and allows revocation", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const user = userEvent.setup();
  client.post.mockResolvedValue({
    data: { data: [item, { kind: "login", teacher_id: "two", name: "Already Linked" }] },
  });
  render(
    <TeacherInvitations
      teachers={[{ id: "one" }, { id: "two", user_account_id: "existing" }]}
      onClose={() => {}}
    />,
  );
  await user.click(screen.getByText("Prepare 2 private links"));
  expect(client.post).toHaveBeenCalledWith("/auth/teacher-invitations", { teacher_ids: ["one", "two"] });
  expect(screen.getAllByText("Copy link")).toHaveLength(2);
  await user.click(screen.getByText("Revoke"));
  expect(client.delete).toHaveBeenCalledWith("/auth/teacher-invitations/one");
});
it("clears the fragment and waits for an explicit activation submission", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/activate-teacher#" + item.token);
  render(
    <MemoryRouter>
      <ActivateTeacher />
    </MemoryRouter>,
  );
  expect(location.hash).toBe("");
  expect(client.post).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("School email"), "teacher@example.org");
  await user.type(screen.getByLabelText("Activation code"), item.code);
  await user.type(screen.getByLabelText("New password"), "TeacherPassword99");
  await user.click(screen.getByText("Activate account"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(
      "/auth/teacher-invitations/accept",
      expect.objectContaining({ token: item.token, code: item.code }),
    ),
  );
});

it("addresses a single WhatsApp chat when a number is available and otherwise leaves the chooser open", () => {
  const url = new URL(whatsappLink({ ...item, whatsapp_number: "+254712345678" }));
  expect(url.pathname).toBe("/254712345678");
  expect(url.searchParams.get("text")).not.toContain(item.code);
  expect(new URL(whatsappLink(item)).pathname).toBe("/");
});
it("activates staff and clears the fragment and waits for an explicit activation submission", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/activate-staff#token=" + item.token);
  render(
    <MemoryRouter>
      <ActivateTeacher staff />
    </MemoryRouter>,
  );
  expect(location.hash).toBe("");
  expect(client.post).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("School email"), "teacher@example.org");
  await user.type(screen.getByLabelText("Activation code"), item.code);
  await user.type(screen.getByLabelText("New password"), "TeacherPassword99");
  await user.click(screen.getByText("Activate account"));
  await waitFor(() =>
    expect(client.post).toHaveBeenCalledWith(
      "/auth/staff-invitations/accept",
      expect.objectContaining({ token: item.token, code: item.code }),
    ),
  );
});

it("activates the invited administrator only after password confirmation", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/activate-admin#token=" + item.token);
  render(<MemoryRouter><ActivateTeacher administrator /></MemoryRouter>);
  expect(location.hash).toBe("");
  await user.type(screen.getByLabelText("School email"), "admin@example.org");
  await user.type(screen.getByLabelText("Activation code"), item.code);
  await user.type(screen.getByLabelText("New password"), "AdminPassword99");
  const confirm = screen.getByLabelText("Confirm password");
  await user.type(confirm, "mismatch");
  await user.click(screen.getByText("Activate account"));
  expect(client.post).not.toHaveBeenCalled();
  await user.clear(confirm);
  await user.type(confirm, "AdminPassword99");
  await user.click(screen.getByText("Activate account"));
  expect(client.post).toHaveBeenCalledWith("/auth/admin-invitations/accept", {
    token: item.token, code: item.code, email: "admin@example.org", password: "AdminPassword99",
  });
  expect(await screen.findByText("Sign in to set up your school")).toBeTruthy();
});
