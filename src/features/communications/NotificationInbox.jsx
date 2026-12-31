import "../daily.css";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { BellRing, CheckCheck } from "lucide-react";

import { communicationsApi } from "../../api";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import { formatTimestamp } from "./communicationsSchemas";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";

export default function NotificationInbox() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ page: 1, limit: 20, unread: "", date_from: "", date_to: "" });
  const [selected, setSelected] = useState(null);

  const inboxQuery = useQuery({
    queryKey: ["communications", "notifications", filters],
    queryFn: () =>
      communicationsApi.listNotifications(
        Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "")),
      ),
  });
  const notifications = inboxQuery.data?.data ?? [];

  const unreadQuery = useQuery({
    queryKey: ["communications", "unread-count"],
    queryFn: () => communicationsApi.unreadCount(),
  });
  const unreadCount = unreadQuery.data?.data?.unread_count ?? 0;

  const invalidateInbox = () => {
    queryClient.invalidateQueries({ queryKey: ["communications", "notifications"] });
    queryClient.invalidateQueries({ queryKey: ["communications", "unread-count"] });
  };

  const markReadMutation = useMutation({
    mutationFn: (notificationId) => communicationsApi.markNotificationRead(notificationId),
    onSuccess: () => invalidateInbox(),
    onError: (error) => {
      toast.error(error.message || "Could not mark notification as read");
      invalidateInbox();
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => communicationsApi.markAllNotificationsRead(),
    onSuccess: (response) => {
      invalidateInbox();
      toast.success(`${response?.data?.updated_count ?? 0} notifications marked as read`);
    },
    onError: (error) => toast.error(error.message || "Could not mark all notifications as read"),
  });

  const openNotification = (row) => {
    setSelected(row);
    if (!row.read_at) {
      markReadMutation.mutate(row.notification_id, {
        onSuccess: (response) => {
          const updated = response?.data;
          if (updated) setSelected((current) => (current ? { ...current, ...updated } : current));
        },
      });
    }
  };

  return (
    <div className="daily-home space-y-5">
      <PageHeader
        title="Notifications"
        description="Announcements addressed to you."
        action={
          <button
            className="btn-primary"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck size={15} /> Mark all read
            {unreadCount > 0 ? ` (${unreadCount} unread)` : ""}
          </button>
        }
      />

      <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Show unread only"
              checked={filters.unread === "true"}
              onChange={(event) =>
                setFilters({ ...filters, page: 1, unread: event.target.checked ? "true" : "" })
              }
            />
            Unread only
          </label>
          <span className="daily-pill inline-flex items-center gap-1.5">
            <BellRing size={14} aria-hidden /> {unreadCount} unread
          </span>
          <input
            type="date"
            className="input-field sm:max-w-[180px]"
            aria-label="Published from date"
            value={filters.date_from}
            onChange={(event) => setFilters({ ...filters, page: 1, date_from: event.target.value })}
          />
          <input
            type="date"
            className="input-field sm:max-w-[180px]"
            aria-label="Published to date"
            value={filters.date_to}
            onChange={(event) => setFilters({ ...filters, page: 1, date_to: event.target.value })}
          />
        </div>

        {inboxQuery.isLoading ? (
          <EmptyState>Loading notifications…</EmptyState>
        ) : inboxQuery.isError ? (
          <EmptyState>Could not load notifications: {inboxQuery.error.message}</EmptyState>
        ) : notifications.length === 0 ? (
          <EmptyState>No notifications found.</EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-gray-100">
              {notifications.map((row) => (
                <li key={row.notification_id} className="daily-message" data-unread={!row.read_at}>
                  <button
                    type="button"
                    className="w-full text-left px-2 py-3 hover:bg-gray-50 rounded-lg"
                    onClick={() => openNotification(row)}
                    aria-label={`${row.read_at ? "Read" : "Unread"}: ${row.title}`}
                  >
                    <span className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${row.read_at ? "bg-gray-300" : "bg-blue-600"}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-words text-sm ${row.read_at ? "text-gray-700" : "font-semibold text-gray-900"}`}
                        >
                          {row.title}
                        </span>
                        <span className="line-clamp-2 text-sm text-gray-600">
                          {row.body}
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-600">
                          {formatTimestamp(row.published_at)}
                          {" · "}
                          {row.read_at ? `Read ${formatTimestamp(row.read_at)}` : "Unread"}
                          {(row.learner_ids?.length ?? 0) > 0 && (
                            <> · Applies to learner context: {row.learner_ids.join(", ")}</>
                          )}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination
              meta={inboxQuery.data?.meta}
              page={filters.page}
              onPageChange={(page) => setFilters({ ...filters, page })}
            />
          </>
        )}
      </section>

      {selected && (
        <Modal isOpen onClose={() => setSelected(null)} title={selected.title} maxWidth="max-w-2xl">
          <div className="space-y-3">
            <p className="text-xs text-gray-500">
              {formatTimestamp(selected.published_at)}
              {" · "}
              {selected.read_at ? `Read ${formatTimestamp(selected.read_at)}` : "Unread"}
            </p>
            <p className="text-sm whitespace-pre-wrap">{selected.body}</p>
            {(selected.learner_ids?.length ?? 0) > 0 && (
              <p className="text-xs text-gray-500">
                Applies to your verified learner associations: {selected.learner_ids.join(", ")}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
