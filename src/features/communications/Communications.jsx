import ManagementDirectory from "../academic/ManagementDirectory";
import "../daily.css";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Eye, Megaphone, Pencil, Send, Trash2, Undo2, Users } from "lucide-react";

import { attendanceApi, communicationsApi } from "../../api";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import DataTable from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";
import AnnouncementForm from "./AnnouncementForm";
import { formatTimestamp, withdrawAnnouncementFormSchema } from "./communicationsSchemas";

const rolesFor = (role, roles) => new Set([role, ...(roles || [])].filter(Boolean));
const isAdminRole = (role, roles) => ["admin", "SCHOOL_ADMIN"].some((v) => rolesFor(role, roles).has(v));
const isTeacherRole = (role, roles) => ["teacher", "TEACHER"].some((v) => rolesFor(role, roles).has(v));

const statusClass = {
  DRAFT: "bg-amber-100 text-amber-800",
  SCHEDULED: "bg-purple-100 text-purple-800",
  PUBLISHED: "bg-green-100 text-green-800",
  WITHDRAWN: "bg-gray-200 text-gray-700",
};

const unwrap = (response) => response?.data ?? response;

async function fetchAllClasses() {
  const first = await attendanceApi.listClasses({ page: 1, limit: 100 });
  const rows = [...(first?.data ?? [])];
  const totalPages = first?.meta?.total_pages ?? 1;
  for (let page = 2; page <= totalPages; page += 1) {
    const next = await attendanceApi.listClasses({ page, limit: 100 });
    rows.push(...(next?.data ?? []));
  }
  return rows;
}

export default function Communications() {
  const { user, role, roles } = useAuth();
  const queryClient = useQueryClient();
  const admin = isAdminRole(role, roles);
  const teacher = isTeacherRole(role, roles);
  const staff = admin || teacher;

  const layout = useState(true);
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: "", class_id: "", date_from: "", date_to: "" });
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [detailId, setDetailId] = useState("");
  const [recipientsId, setRecipientsId] = useState("");
  const [recipientsPage, setRecipientsPage] = useState(1);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [publishTarget, setPublishTarget] = useState(null);

  const classesQuery = useQuery({
    queryKey: ["communications", "classes"],
    queryFn: fetchAllClasses,
    enabled: staff,
  });
  const classes = classesQuery.data ?? [];
  const classNameById = new Map(classes.map((item) => [item.id, item.name]));

  const listQuery = useQuery({
    queryKey: ["communications", "announcements", filters],
    queryFn: () =>
      communicationsApi.listAnnouncements(
        Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "")),
      ),
  });
  const announcements = unwrap(listQuery.data) ?? [];

  const detailQuery = useQuery({
    queryKey: ["communications", "announcement", detailId],
    queryFn: () => communicationsApi.getAnnouncement(detailId),
    enabled: Boolean(detailId),
  });
  const detail = unwrap(detailQuery.data);

  const recipientsQuery = useQuery({
    queryKey: ["communications", "recipients", recipientsId, recipientsPage],
    queryFn: () =>
      communicationsApi.listRecipients(recipientsId, { page: recipientsPage, limit: 20 }),
    enabled: Boolean(recipientsId),
  });

  const invalidateAnnouncements = () =>
    queryClient.invalidateQueries({ queryKey: ["communications", "announcements"] });

  const publishMutation = useMutation({
    mutationFn: (id) => communicationsApi.publishAnnouncement(id),
    onSuccess: () => {
      invalidateAnnouncements();
      toast.success("Announcement published");
      setPublishTarget(null);
    },
    onError: (error) => toast.error(error.message || "Could not publish announcement"),
  });

  const withdrawMutation = useMutation({
    mutationFn: ({ id, reason }) => communicationsApi.withdrawAnnouncement(id, { reason }),
    onSuccess: () => {
      invalidateAnnouncements();
      toast.success("Announcement withdrawn");
      setWithdrawTarget(null);
      setWithdrawReason("");
    },
    onError: (error) => toast.error(error.message || "Could not withdraw announcement"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => communicationsApi.deleteAnnouncement(id),
    onSuccess: () => {
      invalidateAnnouncements();
      toast.success("Announcement deleted");
      setDeleteTarget(null);
    },
    onError: (error) => toast.error(error.message || "Could not delete announcement"),
  });

  const canManage = (row) => admin || row.created_by === user?.id;
  const manager = staff;

  const columns = [
    { key: "title", header: "Title", render: (row) => <span className="font-medium">{row.title}</span> },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`badge ${statusClass[row.status] || "bg-gray-100 text-gray-700"}`}>{row.status}</span>
      ),
    },
    {
      key: "audience",
      header: "Recipients",
      render: (row) =>
        row.recipient_count !== undefined && row.recipient_count !== null
          ? `${row.recipient_count} recipients`
          : "Published",
    },
    { key: "published_at", header: "Published", render: (row) => formatTimestamp(row.published_at) },
    { key: "expires_at", header: "Expires", render: (row) => formatTimestamp(row.expires_at) },
  ];

  const rowActions = (row) => (
    <>
      <button
        type="button"
        className="btn-secondary"
        aria-label={`View ${row.title}`}
        onClick={() => setDetailId(row.id)}
      >
        <Eye size={14} /> View
      </button>
      {manager && canManage(row) && (row.status === "DRAFT" || row.status === "SCHEDULED") && (
        <>
          <button
            type="button"
            className="btn-secondary"
            aria-label={`Edit ${row.title}`}
            onClick={() => {
              setEditingId(row.id);
              setFormOpen(true);
            }}
          >
            <Pencil size={14} /> Edit
          </button>
          <button
            type="button"
            className="btn-secondary"
            aria-label={`Delete ${row.title}`}
            onClick={() => setDeleteTarget(row)}
          >
            <Trash2 size={14} /> Delete
          </button>
        </>
      )}
      {manager && canManage(row) && (row.status === "DRAFT" || row.status === "SCHEDULED") && (
        <button
          type="button"
          className="btn-primary"
          aria-label={`Publish ${row.title}`}
          disabled={publishMutation.isPending}
          onClick={() => setPublishTarget(row)}
        >
          <Send size={14} /> Publish
        </button>
      )}
      {manager && canManage(row) && row.status === "PUBLISHED" && (
        <button
          type="button"
          className="btn-secondary"
          aria-label={`Withdraw ${row.title}`}
          onClick={() => {
            setWithdrawTarget(row);
            setWithdrawReason("");
          }}
        >
          <Undo2 size={14} /> Withdraw
        </button>
      )}
      {manager && canManage(row) && (
        <button
          type="button"
          className="btn-secondary"
          aria-label={`Recipients for ${row.title}`}
          onClick={() => {
            setRecipientsId(row.id);
            setRecipientsPage(1);
          }}
        >
          <Users size={14} /> Recipients
        </button>
      )}
    </>
  );

  const submitWithdraw = () => {
    const parsed = withdrawAnnouncementFormSchema.safeParse({ reason: withdrawReason });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "A withdrawal reason is required.");
      return;
    }
    withdrawMutation.mutate({ id: withdrawTarget.id, reason: parsed.data.reason });
  };

  return (
    <div className="daily-home space-y-5">
      <PageHeader
        title="Communications"
        description={
          staff
            ? admin
              ? "Manage schoolwide and class announcements."
              : "Announcements for your assigned classes."
            : "Announcements addressed to you."
        }
        action={
          staff ? (
            <button
              className="btn-primary"
              onClick={() => {
                setEditingId(null);
                setFormOpen(true);
              }}
            >
              <Megaphone size={15} /> New announcement
            </button>
          ) : null
        }
      />

      <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 grid gap-2 sm:grid-cols-4">
          {staff && (
            <select
              className="input-field"
              aria-label="Announcement status"
              value={filters.status}
              onChange={(event) => setFilters({ ...filters, page: 1, status: event.target.value })}
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PUBLISHED">Published</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
          )}
          {staff && (
            <select
              className="input-field"
              aria-label="Filter by class"
              value={filters.class_id}
              onChange={(event) => setFilters({ ...filters, page: 1, class_id: event.target.value })}
            >
              <option value="">All classes</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            className="input-field"
            aria-label="Published from date"
            value={filters.date_from}
            onChange={(event) => setFilters({ ...filters, page: 1, date_from: event.target.value })}
          />
          <input
            type="date"
            className="input-field"
            aria-label="Published to date"
            value={filters.date_to}
            onChange={(event) => setFilters({ ...filters, page: 1, date_to: event.target.value })}
          />
        </div>

        {listQuery.isLoading ? (
          <EmptyState>Loading announcements…</EmptyState>
        ) : listQuery.isError ? (
          <EmptyState>Could not load announcements: {listQuery.error.message}</EmptyState>
        ) : announcements.length === 0 ? (
          <EmptyState>No announcements found.</EmptyState>
        ) : (
          <>
            <ManagementDirectory
              layout={layout}
              icon={Megaphone}
              primary="title"
              meta={listQuery.data?.meta}
              data={announcements}
              columns={columns}
              keyField="id"
              actions={rowActions}
              emptyMessage="No announcements found."
            />
            <Pagination
              meta={listQuery.data?.meta}
              page={filters.page}
              onPageChange={(page) => setFilters({ ...filters, page })}
            />
          </>
        )}
      </section>

      {formOpen && (
        <AnnouncementForm
          announcementId={editingId}
          classes={classes}
          isTeacher={teacher && !admin}
          onClose={() => {
            setFormOpen(false);
            setEditingId(null);
          }}
          onSaved={() => invalidateAnnouncements()}
        />
      )}

      {detailId && (
        <Modal isOpen onClose={() => setDetailId("")} title={detail?.title ?? "Announcement"} maxWidth="max-w-2xl">
          {detailQuery.isLoading ? (
            <p className="text-sm text-gray-500">Loading announcement…</p>
          ) : detailQuery.isError ? (
            <p role="alert" className="text-sm text-red-700">
              Could not load announcement: {detailQuery.error.message}
            </p>
          ) : detail ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge ${statusClass[detail.status] || "bg-gray-100 text-gray-700"}`}>
                  {detail.status}
                </span>
                {detail.creator_role && <span className="text-xs text-gray-500">From: {detail.creator_role}</span>}
                {detail.recipient_count !== undefined && (
                  <span className="text-xs text-gray-500">{detail.recipient_count} recipients</span>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap">{detail.body}</p>
              <dl className="text-xs text-gray-500 space-y-1">
                <div>
                  <dt className="inline font-medium">Published: </dt>
                  <dd className="inline">{formatTimestamp(detail.published_at)}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Expires: </dt>
                  <dd className="inline">{formatTimestamp(detail.expires_at)}</dd>
                </div>
                {Array.isArray(detail.targets) && detail.targets.length > 0 && (
                  <div>
                    <dt className="inline font-medium">Targets: </dt>
                    <dd className="inline">
                      {detail.targets
                        .map((t) => (t.target_type === "SCHOOLWIDE" ? "Schoolwide" : classNameById.get(t.class_id) ?? t.class_id))
                        .join(", ")}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          ) : null}
        </Modal>
      )}

      {recipientsId && (
        <Modal isOpen onClose={() => setRecipientsId("")} title="Recipients" maxWidth="max-w-2xl">
          {recipientsQuery.isLoading ? (
            <p className="text-sm text-gray-500">Loading recipients…</p>
          ) : recipientsQuery.isError ? (
            <p role="alert" className="text-sm text-red-700">
              Could not load recipients: {recipientsQuery.error.message}
            </p>
          ) : (
            <>
              <DataTable
                data={unwrap(recipientsQuery.data) ?? []}
                keyField="id"
                columns={[
                  { key: "recipient_email", header: "Recipient" },
                  { key: "recipient_role", header: "Role" },
                  {
                    key: "contexts",
                    header: "Contexts",
                    render: (row) =>
                      [
                        ...(row.learner_ids ?? []),
                        ...(row.class_ids ?? []),
                      ].join(", ") || "—",
                  },
                  { key: "read_at", header: "Read", render: (row) => (row.read_at ? formatTimestamp(row.read_at) : "Unread") },
                ]}
                emptyMessage="No recipients recorded."
              />
              <Pagination
                meta={recipientsQuery.data?.meta}
                page={recipientsPage}
                onPageChange={setRecipientsPage}
              />
            </>
          )}
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        onConfirm={() => publishTarget && publishMutation.mutate(publishTarget.id)}
        title="Publish announcement"
        message={publishTarget ? `Publish “${publishTarget.title}” now? Recipients will be snapshotted at publication.` : ""}
        confirmLabel="Publish"
        tone="primary"
        isLoading={publishMutation.isPending}
      />

      {withdrawTarget && (
        <Modal isOpen onClose={() => setWithdrawTarget(null)} title="Withdraw announcement" maxWidth="max-w-md">
          <label htmlFor="withdraw-reason" className="block text-xs font-medium text-gray-600 mb-1">
            Reason for withdrawal
          </label>
          <textarea
            id="withdraw-reason"
            aria-label="Withdrawal reason"
            rows={3}
            className="input-field"
            maxLength={500}
            value={withdrawReason}
            onChange={(event) => setWithdrawReason(event.target.value)}
            placeholder="Why is this announcement being withdrawn?"
          />
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-4">
            <button className="btn-secondary w-full sm:w-auto justify-center" onClick={() => setWithdrawTarget(null)}>
              Cancel
            </button>
            <button
              className="btn-danger w-full sm:w-auto justify-center"
              disabled={withdrawMutation.isPending}
              onClick={submitWithdraw}
            >
              {withdrawMutation.isPending ? "Withdrawing…" : "Withdraw"}
            </button>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete announcement"
        message={deleteTarget ? `Delete the unpublished announcement “${deleteTarget.title}”? This cannot be undone.` : ""}
        confirmLabel="Delete"
        tone="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
