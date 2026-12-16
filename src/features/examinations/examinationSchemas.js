import { z } from "zod";

const uuid = z.uuid();
const title = z.string().trim().min(1, "Enter a title.").max(200);
const isoDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Enter a valid date.");
const optionalDate = z.preprocess(
  (value) => value === "" ? null : value,
  z.union([isoDate, z.null()]).optional(),
);

function orderedDates(value, context) {
  if (value.starts_on && value.ends_on && value.ends_on < value.starts_on) {
    context.addIssue({
      code: "custom",
      path: ["ends_on"],
      message: "End date must not be before start date.",
    });
  }
}

export const examinationSchemas = {
  create: z.object({
    academic_year_id: uuid,
    term_id: uuid,
    title,
    starts_on: optionalDate,
    ends_on: optionalDate,
  }).superRefine(orderedDates),
  update: z.object({
    title: title.optional(),
    starts_on: optionalDate,
    ends_on: optionalDate,
  }).superRefine((value, context) => {
    if (Object.values(value).every((field) => field === undefined)) {
      context.addIssue({ code: "custom", message: "Change at least one field." });
    }
    orderedDates(value, context);
  }),
  paper: z.object({
    paper_code: z.string().trim().min(1, "Enter a paper code.").max(50).transform((value) => value.toUpperCase()),
    title,
    maximum_marks: z.coerce.number().positive("Maximum marks must be greater than zero."),
    display_order: z.preprocess(
      (value) => value === "" || value === undefined ? undefined : value,
      z.coerce.number().int().positive().optional(),
    ),
  }),
  weightScheme: z.object({
    term_id: uuid,
    class_subject_allocation_id: uuid,
    effective_from: isoDate,
    allocations: z.array(z.object({
      examination_subject_id: uuid,
      weight_percentage: z.coerce.number().min(0.0001).max(100),
    })).min(1),
  }).superRefine((value, context) => {
    const total = value.allocations.reduce((sum, item) => sum + item.weight_percentage, 0);
    if (new Set(value.allocations.map((item) => item.examination_subject_id)).size !== value.allocations.length) {
      context.addIssue({
        code: "custom",
        path: ["allocations"],
        message: "Each assessment period may be selected only once.",
      });
    }
    if (Math.abs(total - 100) > 0.00005) {
      context.addIssue({
        code: "custom",
        path: ["allocations"],
        message: "Assessment weights must total exactly 100%.",
      });
    }
  }),
  rosterCorrection: z.object({
    learner_id: z.preprocess((value) => value === "" ? undefined : value, uuid.optional()),
    placement_id: z.preprocess((value) => value === "" ? undefined : value, uuid.optional()),
    reason: z.string().trim().min(1, "Enter a correction reason.").max(500),
  }).superRefine((value, context) => {
    if (!value.learner_id && !value.placement_id) {
      context.addIssue({ code: "custom", message: "Select a learner or placement to correct." });
    }
  }),
};
