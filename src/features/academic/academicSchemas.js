import { z } from "zod";

const text = (max) => z.string().trim().min(1, "Required").max(max);
const code = text(50).transform((value) => value.toUpperCase());
const name = text(150);
const id = z.uuid("Select a record");
const date = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Enter a valid date");
const number = z.coerce.number().int().positive("Enter a positive integer");
const capacity = z.preprocess((value) => value === "" || value == null ? null : value, number.nullable());
const optionalDate = z.preprocess((value) => value === "" || value == null ? null : value, date.nullable());
const ordered = (schema) => schema.refine((value) => value.ends_on > value.starts_on, {
  path: ["ends_on"], message: "End date must be after start date",
});

export const schemas = {
  years: ordered(z.object({ code, name, starts_on: date, ends_on: date })),
  terms: ordered(z.object({ term_number: number, name, starts_on: date, ends_on: date })),
  divisions: z.object({ code, name }),
  grades: z.object({ code, name, display_order: number }),
  classCreate: z.object({ academic_year_id: id, grade_level_id: id, name, capacity }),
  classEdit: z.object({ name, capacity }),
  learners: z.object({
    admission_number: text(100), first_name: text(100), last_name: text(100), date_of_birth: optionalDate,
  }),
  initial: z.object({ class_id: id, starts_on: date, reason: text(500) }),
  transition: z.discriminatedUnion("operation", [
    ...["TRANSFER", "PROMOTION", "REPETITION"].map((operation) => z.object({
      operation: z.literal(operation), destination_class_id: id, effective_on: date, reason: text(500),
    })),
    ...["COMPLETION", "LEFT_SCHOOL"].map((operation) => z.object({
      operation: z.literal(operation), effective_on: date, reason: text(500),
    })),
  ]),
  reason: z.object({ reason: text(500) }),
};
