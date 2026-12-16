import { z } from "zod";

// Mirrors the backend Communications schemas (title/body bounds, targeting
// rules, scheduled/draft rules). Server validation remains authoritative.

const titleSchema = z.string().trim().min(1, "Title is required.").max(200, "Title must be at most 200 characters.");
const bodySchema = z.string().trim().min(1, "Body is required.").max(2000, "Body must be at most 2000 characters.");

const isParseableLocalDateTime = (value) => {
  if (!value) return true;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
};

function validateTargeting(value, context) {
  if (value.audience === "SCHOOLWIDE" && (value.class_ids?.length ?? 0) > 0) {
    context.addIssue({ code: "custom", path: ["class_ids"], message: "A schoolwide announcement must not include class targets." });
  }
  if (value.audience === "CLASS" && (value.class_ids?.length ?? 0) === 0) {
    context.addIssue({ code: "custom", path: ["class_ids"], message: "Select at least one class." });
  }
  if (value.class_ids && new Set(value.class_ids).size !== value.class_ids.length) {
    context.addIssue({ code: "custom", path: ["class_ids"], message: "Duplicate class targets are not allowed." });
  }
}

export const createAnnouncementFormSchema = z
  .object({
    title: titleSchema,
    body: bodySchema,
    audience: z.enum(["SCHOOLWIDE", "CLASS"]),
    class_ids: z.array(z.string()).optional(),
    status: z.enum(["DRAFT", "SCHEDULED"]),
    publish_at: z.string().optional(),
    expires_at: z.string().optional(),
  })
  .superRefine((value, context) => {
    validateTargeting(value, context);
    if (value.status === "SCHEDULED") {
      if (!value.publish_at) {
        context.addIssue({ code: "custom", path: ["publish_at"], message: "Publication time is required for scheduled announcements." });
      } else if (!isParseableLocalDateTime(value.publish_at)) {
        context.addIssue({ code: "custom", path: ["publish_at"], message: "Enter a valid publication date and time." });
      } else if (new Date(value.publish_at).getTime() <= Date.now()) {
        context.addIssue({ code: "custom", path: ["publish_at"], message: "Publication time must be in the future." });
      }
    }
    if (value.status === "DRAFT" && value.publish_at) {
      context.addIssue({ code: "custom", path: ["publish_at"], message: "Draft announcements cannot have a publication time." });
    }
    if (value.publish_at && !isParseableLocalDateTime(value.publish_at)) {
      context.addIssue({ code: "custom", path: ["publish_at"], message: "Enter a valid publication date and time." });
    }
    if (value.expires_at && !isParseableLocalDateTime(value.expires_at)) {
      context.addIssue({ code: "custom", path: ["expires_at"], message: "Enter a valid expiry date and time." });
    }
    if (value.publish_at && value.expires_at && isParseableLocalDateTime(value.publish_at) && isParseableLocalDateTime(value.expires_at)) {
      if (new Date(value.expires_at).getTime() <= new Date(value.publish_at).getTime()) {
        context.addIssue({ code: "custom", path: ["expires_at"], message: "Expiry must be later than publication time." });
      }
    }
  });

export const updateAnnouncementFormSchema = z
  .object({
    title: titleSchema.optional(),
    body: bodySchema.optional(),
    audience: z.enum(["SCHOOLWIDE", "CLASS"]).optional(),
    class_ids: z.array(z.string()).optional(),
    publish_at: z.string().nullable().optional(),
    expires_at: z.string().nullable().optional(),
  })
  .superRefine((value, context) => {
    if ((value.audience !== undefined) !== (value.class_ids !== undefined)) {
      context.addIssue({
        code: "custom",
        path: ["audience"],
        message: "Audience and classes must be provided together.",
      });
    }
    if (value.audience !== undefined) validateTargeting(value, context);
    if (value.publish_at && !isParseableLocalDateTime(value.publish_at)) {
      context.addIssue({ code: "custom", path: ["publish_at"], message: "Enter a valid publication date and time." });
    }
    if (value.expires_at && !isParseableLocalDateTime(value.expires_at)) {
      context.addIssue({ code: "custom", path: ["expires_at"], message: "Enter a valid expiry date and time." });
    }
    if (value.publish_at && value.expires_at && isParseableLocalDateTime(value.publish_at) && isParseableLocalDateTime(value.expires_at)) {
      if (new Date(value.expires_at).getTime() <= new Date(value.publish_at).getTime()) {
        context.addIssue({ code: "custom", path: ["expires_at"], message: "Expiry must be later than publication time." });
      }
    }
  });

export const withdrawAnnouncementFormSchema = z.object({
  reason: z.string().trim().min(1, "A withdrawal reason is required.").max(500, "Reason must be at most 500 characters."),
});

/**
 * Convert a `datetime-local` wall-clock value (browser local timezone)
 * to an offset-bearing ISO timestamp for the backend. Returns undefined
 * for empty input; never sends a naive timestamp.
 */
export const localInputToIso = (value) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString();
};

/** Convert an ISO timestamp to a `datetime-local` value in the browser's local timezone. */
export const isoToLocalInput = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const formatTimestamp = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};
