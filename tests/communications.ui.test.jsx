import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import Communications from "../src/features/communications/Communications.jsx";
import NotificationInbox from "../src/features/communications/NotificationInbox.jsx";
import Sidebar from "../src/components/layout/Sidebar.jsx";
import { attendanceApi, communicationsApi } from "../src/api";
import { useAuth } from "../src/context/AuthContext";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../src/api", () => ({
  attendanceApi: { listClasses: vi.fn() },
  communicationsApi: {
    createAnnouncement: vi.fn(),
    listAnnouncements: vi.fn(),
    getAnnouncement: vi.fn(),
    updateAnnouncement: vi.fn(),
    deleteAnnouncement: vi.fn(),
    publishAnnouncement: vi.fn(),
    withdrawAnnouncement: vi.fn(),
    listRecipients: vi.fn(),
    listNotifications: vi.fn(),
    unreadCount: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  },
}));

const announcementId = "11111111-1111-4111-8111-111111111111";
const classAId = "22222222-2222-4222-8222-222222222222";
const published = {
  id: announcementId,
  title: "School notice",
  body: "Please read this notice carefully.",
  status: "PUBLISHED",
  published_at: "2026-12-15T08:00:00.000Z",
  expires_at: null,
  created_by: "admin-account",
};

const page = (data) => ({ data, meta: { page: 1, limit: 20, total: data.length, total_pages: 1 } });

function renderWithProviders(element) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
  attendanceApi.listClasses.mockResolvedValue(page([{ id: classAId, name: "Grade 5 A" }]));
  communicationsApi.listAnnouncements.mockResolvedValue(page([published]));
  communicationsApi.getAnnouncement.mockResolvedValue({ data: published });
  communicationsApi.createAnnouncement.mockResolvedValue({ data: published });
  communicationsApi.unreadCount.mockResolvedValue({ data: { unread_count: 3 } });
  communicationsApi.listNotifications.mockResolvedValue(
    page([
      {
        notification_id: "notif-1",
        announcement_id: announcementId,
        title: "School notice",
        body: "Please read this notice carefully.",
        published_at: "2026-12-15T08:00:00.000Z",
        expires_at: null,
        delivered_at: "2026-12-15T08:00:00.000Z",
        read_at: null,
        recipient_role: "GUARDIAN",
        learner_ids: ["learner-1", "learner-2"],
        class_ids: [classAId],
      },
    ]),
  );
  communicationsApi.markNotificationRead.mockResolvedValue({
    data: { notification_id: "notif-1", read_at: "2026-12-15T09:00:00.000Z" },
  });
  communicationsApi.markAllNotificationsRead.mockResolvedValue({ data: { updated_count: 2 } });
});

afterEach(cleanup);

describe("announcements management", () => {
  it("administrator creates a schoolwide draft announcement", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { id: "admin-user" }, role: "admin", roles: ["admin"] });
    renderWithProviders(<Communications />);

    await user.click(await screen.findByRole("button", { name: /new announcement/i }));
    await user.type(await screen.findByLabelText("Title"), "School closed Friday");
    await user.type(await screen.findByLabelText("Body"), "All classes are cancelled on Friday.");
    await user.click(screen.getByText("Preview announcement"));
    expect(screen.getByRole("heading", {name:"School closed Friday"})).toBeTruthy();
    expect(communicationsApi.createAnnouncement).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /create announcement/i }));

    await waitFor(() =>
      expect(communicationsApi.createAnnouncement).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "School closed Friday",
          body: "All classes are cancelled on Friday.",
          audience: "SCHOOLWIDE",
          status: "DRAFT",
        }),
      ),
    );
    const payload = communicationsApi.createAnnouncement.mock.calls[0][0];
    expect(payload.class_ids).toBeUndefined();
  });

  it("teacher creates a class announcement and cannot select schoolwide", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { id: "teacher-user" }, role: "teacher", roles: ["teacher"] });
    renderWithProviders(<Communications />);

    await user.click(await screen.findByRole("button", { name: /new announcement/i }));
    const schoolwide = await screen.findByLabelText(/schoolwide audience/i);
    expect(schoolwide.disabled).toBe(true);

    await user.type(await screen.findByLabelText("Title"), "Class reminder");
    await user.type(await screen.findByLabelText("Body"), "Bring lab coats.");
    await user.click(await screen.findByLabelText(/target class grade 5 a/i));
    await user.click(screen.getByRole("button", { name: /create announcement/i }));

    await waitFor(() =>
      expect(communicationsApi.createAnnouncement).toHaveBeenCalledWith(
        expect.objectContaining({ audience: "CLASS", class_ids: [classAId] }),
      ),
    );
    expect(attendanceApi.listClasses).toHaveBeenCalled();
  });

  it("learner sees a read-only received announcement without management controls", async () => {
    useAuth.mockReturnValue({ user: { id: "learner-user" }, role: "learner", roles: ["learner"] });
    communicationsApi.listAnnouncements.mockResolvedValue(
      page([{ ...published, created_by: undefined, recipient_count: undefined }]),
    );
    renderWithProviders(<Communications />);

    expect((await screen.findAllByText("School notice")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /new announcement/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /publish/i })).toBeNull();
  });
});

describe("notification inbox", () => {
  it("guardian sees verified learner contexts and can mark one read", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { id: "guardian-user" }, role: "guardian", roles: ["guardian"] });
    renderWithProviders(<NotificationInbox />);

    expect(await screen.findByText("School notice")).toBeTruthy();
    expect(screen.getByText(/learner-1/)).toBeTruthy();
    expect(screen.getByText(/learner-2/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /unread: school notice/i }));
    await waitFor(() =>
      expect(communicationsApi.markNotificationRead).toHaveBeenCalledWith("notif-1"),
    );
  });

  it("mark-all uses the backend endpoint and shows the unread count", async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { id: "learner-user" }, role: "learner", roles: ["learner"] });
    renderWithProviders(<NotificationInbox />);

    const markAll = await screen.findByRole("button", { name: /mark all read/i });
    await waitFor(() => expect(communicationsApi.unreadCount).toHaveBeenCalled());
    await user.click(markAll);
    await waitFor(() =>
      expect(communicationsApi.markAllNotificationsRead).toHaveBeenCalledTimes(1),
    );
  });
});

describe("sidebar navigation and unread badge", () => {
  it("shows the unread badge for learners and hides notifications for admins", async () => {
    useAuth.mockReturnValue({ user: { id: "learner-user" }, role: "learner", roles: ["learner"] });
    renderWithProviders(
      <Sidebar open onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} />,
    );
    const notificationsLink = await screen.findByRole("link", { name: /notifications/i });
    await waitFor(() => expect(notificationsLink.textContent).toContain("3"));
    expect(communicationsApi.unreadCount).toHaveBeenCalled();

    vi.mocked(communicationsApi.unreadCount).mockClear();
    useAuth.mockReturnValue({ user: { id: "admin-user" }, role: "admin", roles: ["admin"] });
    cleanup();
    renderWithProviders(
      <Sidebar open onClose={() => undefined} collapsed={false} onCollapsedChange={() => undefined} />,
    );
    expect(screen.queryByRole("link", { name: /notifications/i })).toBeNull();
    expect(communicationsApi.unreadCount).not.toHaveBeenCalled();
  });
});
