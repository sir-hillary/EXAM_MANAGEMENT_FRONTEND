import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Modal from "../../components/ui/Modal";
import { communicationsApi } from "../../api";
import {
  createAnnouncementFormSchema,
  isoToLocalInput,
  localInputToIso,
  updateAnnouncementFormSchema,
} from "./communicationsSchemas";

const unwrap = (response) => response?.data ?? response;

/**
 * Create/edit announcement dialog.
 * - Create: announcementId null.
 * - Edit: announcementId set; detail is fetched (manager view includes
 *   targets) and only changed targeting/dates are sent back, per the
 *   backend PATCH contract (audience+class_ids together).
 */
export default function AnnouncementForm({ announcementId, classes, isTeacher, onClose, onSaved }) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(announcementId);

  const detailQuery = useQuery({
    queryKey: ["communications", "announcement", announcementId],
    queryFn: () => communicationsApi.getAnnouncement(announcementId),
    enabled: isEdit,
  });
  const existing = isEdit ? unwrap(detailQuery.data) : null;

  const defaultTargeting = useMemo(() => {
    if (!existing) {
      return { audience: isTeacher ? "CLASS" : "SCHOOLWIDE", class_ids: [] };
    }
    const targets = existing.targets ?? [];
    return {
      audience: targets.some((t) => t.target_type === "SCHOOLWIDE") ? "SCHOOLWIDE" : "CLASS",
      class_ids: targets.filter((t) => t.class_id).map((t) => t.class_id),
    };
  }, [existing, isTeacher]);

  const form = useForm({
    resolver: zodResolver(isEdit ? updateAnnouncementFormSchema : createAnnouncementFormSchema),
    defaultValues: {
      title: "",
      body: "",
      audience: isTeacher ? "CLASS" : "SCHOOLWIDE",
      class_ids: [],
      ...(isEdit ? {} : { status: "DRAFT", publish_at: "", expires_at: "" }),
    },
  });
  const { register, handleSubmit, reset, control, formState: { errors } } = form;
  const [headline, message] = useWatch({ control, name: ["title", "body"] });
  const audience = useWatch({ control, name: "audience" });
  const watchedStatus = useWatch({ control, name: "status" });
  const selectedClassIds = useWatch({ control, name: "class_ids" }) ?? [];
  const status = isEdit ? existing?.status : watchedStatus;

  useEffect(() => {
    if (!existing) return;
    reset({
      title: existing.title ?? "",
      body: existing.body ?? "",
      audience: defaultTargeting.audience,
      class_ids: defaultTargeting.class_ids,
      publish_at: isoToLocalInput(existing.publish_at),
      expires_at: isoToLocalInput(existing.expires_at),
    });
  }, [existing, defaultTargeting, reset]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["communications", "announcements"] });
    if (announcementId) {
      queryClient.invalidateQueries({ queryKey: ["communications", "announcement", announcementId] });
    }
  };

  const createMutation = useMutation({
    mutationFn: (values) =>
      communicationsApi.createAnnouncement({
        title: values.title.trim(),
        body: values.body.trim(),
        audience: values.audience,
        ...(values.audience === "CLASS" ? { class_ids: values.class_ids ?? [] } : {}),
        status: values.status,
        ...(values.status === "SCHEDULED" ? { publish_at: localInputToIso(values.publish_at) } : {}),
        ...(values.expires_at ? { expires_at: localInputToIso(values.expires_at) } : {}),
      }),
    onSuccess: (response) => {
      invalidate();
      toast.success("Announcement created");
      onSaved?.(unwrap(response));
      onClose();
    },
    onError: (error) => toast.error(error.message || "Could not create announcement"),
  });

  const updateMutation = useMutation({
    mutationFn: (values) => {
      const payload = {};
      if (values.title?.trim() !== existing.title) payload.title = values.title.trim();
      if (values.body?.trim() !== existing.body) payload.body = values.body.trim();
      const targetingChanged =
        values.audience !== defaultTargeting.audience ||
        JSON.stringify([...(values.class_ids ?? [])].sort()) !==
          JSON.stringify([...defaultTargeting.class_ids].sort());
      if (targetingChanged) {
        payload.audience = values.audience;
        payload.class_ids = values.audience === "CLASS" ? values.class_ids ?? [] : [];
      }
      const initialPublish = isoToLocalInput(existing.publish_at);
      if ((values.publish_at ?? "") !== initialPublish) {
        payload.publish_at = values.publish_at ? localInputToIso(values.publish_at) : null;
      }
      const initialExpires = isoToLocalInput(existing.expires_at);
      if ((values.expires_at ?? "") !== initialExpires) {
        payload.expires_at = values.expires_at ? localInputToIso(values.expires_at) : null;
      }
      return communicationsApi.updateAnnouncement(announcementId, payload);
    },
    onSuccess: (response) => {
      invalidate();
      toast.success("Announcement updated");
      onSaved?.(unwrap(response));
      onClose();
    },
    onError: (error) => toast.error(error.message || "Could not update announcement"),
  });

  const pending = createMutation.isPending || updateMutation.isPending || (isEdit && detailQuery.isLoading);

  const onSubmit = (values) => {
    if (isEdit) updateMutation.mutate(values);
    else createMutation.mutate(values);
  };

  const toggleClass = (classId, checked) => {
    const current = form.getValues("class_ids") ?? [];
    form.setValue(
      "class_ids",
      checked ? [...current, classId] : current.filter((id) => id !== classId),
      { shouldValidate: true },
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? "Edit announcement" : "New announcement"}
      maxWidth="max-w-2xl"
    >
      {isEdit && detailQuery.isLoading ? (
        <p className="text-sm text-gray-500">Loading announcement…</p>
      ) : isEdit && detailQuery.isError ? (
        <p role="alert" className="text-sm text-red-700">
          Could not load announcement: {detailQuery.error.message}
        </p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div>
            <label htmlFor="announcement-title" className="block text-xs font-medium text-gray-600 mb-1">
              Title
            </label>
            <input
              id="announcement-title"
              aria-label="Title"
              className="input-field"
              maxLength={200}
              placeholder="Announcement title"
              {...register("title")}
            />
            {errors.title && <p role="alert" className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
          </div>

          <div>
            <label htmlFor="announcement-body" className="block text-xs font-medium text-gray-600 mb-1">
              Body
            </label>
            <textarea
              id="announcement-body"
              aria-label="Body"
              rows={5}
              className="input-field"
              maxLength={2000}
              placeholder="Announcement details"
              {...register("body")}
            />
            <p className="text-right text-xs text-slate-500">{message?.length || 0} / 2000</p>
            {errors.body && <p role="alert" className="mt-1 text-xs text-red-600">{errors.body.message}</p>}
          </div>

          <fieldset>
            <legend className="text-xs font-medium text-gray-600 mb-1">Audience</legend>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  value="SCHOOLWIDE"
                  disabled={isTeacher}
                  aria-label="Schoolwide audience"
                  {...register("audience")}
                />
                Schoolwide
                {isTeacher && <span className="text-xs text-gray-400">(administrators only)</span>}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" value="CLASS" aria-label="Specific classes audience" {...register("audience")} />
                Specific classes
              </label>
            </div>
            {errors.audience && <p role="alert" className="mt-1 text-xs text-red-600">{errors.audience.message}</p>}
          </fieldset>

          {audience === "CLASS" && (
            <fieldset>
              <legend className="text-xs font-medium text-gray-600 mb-1">Classes</legend>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 p-2 space-y-1">
                {classes.length === 0 ? (
                  <p className="text-sm text-gray-500">No classes available.</p>
                ) : (
                  classes.map((item) => (
                    <label key={item.id} className="flex items-center gap-2 text-sm px-1 py-0.5">
                      <input
                        type="checkbox"
                        aria-label={`Target class ${item.name}`}
                        checked={selectedClassIds.includes(item.id)}
                        onChange={(event) => toggleClass(item.id, event.target.checked)}
                      />
                      {item.name}
                      {item.grade_name ? ` · ${item.grade_name}` : ""}
                    </label>
                  ))
                )}
              </div>
              {errors.class_ids && <p role="alert" className="mt-1 text-xs text-red-600">{errors.class_ids.message}</p>}
            </fieldset>
          )}

          {!isEdit && (
            <div>
              <label htmlFor="announcement-status" className="block text-xs font-medium text-gray-600 mb-1">
                Publication
              </label>
              <select id="announcement-status" aria-label="Publication" className="input-field" {...register("status")}>
                <option value="DRAFT">Save as draft</option>
                <option value="SCHEDULED">Schedule publication</option>
              </select>
            </div>
          )}

          {(isEdit || status === "SCHEDULED") && (
            <div>
              <label htmlFor="announcement-publish-at" className="block text-xs font-medium text-gray-600 mb-1">
                Publish at {isEdit ? "(empty = draft, no scheduled time)" : "(required for scheduled)"}
              </label>
              <input
                id="announcement-publish-at"
                type="datetime-local"
                aria-label="Publish at"
                className="input-field"
                {...register("publish_at")}
              />
              {errors.publish_at && <p role="alert" className="mt-1 text-xs text-red-600">{errors.publish_at.message}</p>}
            </div>
          )}

          <div>
            <label htmlFor="announcement-expires-at" className="block text-xs font-medium text-gray-600 mb-1">
              Expires at (optional)
            </label>
            <input
              id="announcement-expires-at"
              type="datetime-local"
              aria-label="Expires at"
              className="input-field"
              {...register("expires_at")}
            />
            {errors.expires_at && <p role="alert" className="mt-1 text-xs text-red-600">{errors.expires_at.message}</p>}
          </div>

          <details className="rounded-xl border border-teal-100 bg-teal-50 p-4 text-sm text-teal-950">
            <summary className="cursor-pointer font-semibold">Preview announcement</summary>
            <p className="mt-3 text-xs">{audience === "SCHOOLWIDE" ? "Schoolwide" : selectedClassIds.length + " classes selected"}</p>
            <h3 className="mt-2 font-bold break-words">{headline || "Untitled"}</h3>
            <p className="mt-1 whitespace-pre-wrap break-words">{message || "Add a message to preview it here."}</p>
          </details>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary w-full sm:w-auto justify-center" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary w-full sm:w-auto justify-center" disabled={pending}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Create announcement"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
