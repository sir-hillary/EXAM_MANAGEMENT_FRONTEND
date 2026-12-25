import { z } from "zod";

const trimmed = (maximum) => z.string().trim().min(1).max(maximum);
const optionalContact = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().email().max(254).toLowerCase().nullable().optional(),
);
const whatsappNumber = z.string().trim().max(32)
  .transform(value => value.replace(/[ ()-]/g, "").replace(/^0([17][0-9]{8})$/, "+254$1").replace(/^254([17][0-9]{8})$/, "+254$1"))
  .refine(value => /^[+][1-9][0-9]{7,14}$/.test(value) && (!value.startsWith("+254") || /^[+]254[17][0-9]{8}$/.test(value)),
    "Use a Kenyan mobile number or include the international prefix (+).")
  .nullable().optional();

const optionalCode = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().min(1).max(50).transform((value) => value.toUpperCase()).nullable().optional(),
);
const optionalUuid = z.preprocess(
  (value) => (value === "" ? null : value),
  z.uuid().nullable().optional(),
);
const date = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Enter a valid date.");

export const teachingSchemas = {
  teacher: z.object({
    first_name: trimmed(100),
    last_name: trimmed(100),
    employee_number: optionalCode,
    email: optionalContact,
    whatsapp_number: z.preprocess(value => typeof value === "string" && !value.trim() ? null : value, whatsappNumber),
    user_account_id: optionalUuid,
  }),
  subject: z.object({
    code: trimmed(50).transform((value) => value.toUpperCase()),
    name: trimmed(150),
  }),
  offering: z.object({
    academic_year_id: z.uuid(),
    class_id: z.uuid(),
    subject_id: z.uuid(),
  }),
  assignment: z.object({
    teacher_id: z.uuid(),
    starts_on: date,
    reason: trimmed(500),
  }),
  endAssignment: z.object({
    ends_on: date,
    reason: trimmed(500),
  }),
  replaceAssignment: z.object({
    teacher_id: z.uuid(),
    effective_on: date,
    reason: trimmed(500),
  }),
};
