import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Dialog from "../../components/ui/Dialog.jsx";
import FormField from "../../components/ui/FormField.jsx";
import { schedulingApi } from "../../api/scheduling.api.js";
import { teachingApi } from "../../api/teaching.api.js";
import { fetchAllPages, WEEKDAY_LABELS, invalidateTimetableQueries, labelOrId } from "./scheduling.utils.js";

const timeToMinutes = (value = "") => {
  const [hours = 0, minutes = 0] = String(value).split(":").map(Number);
  return hours * 60 + minutes;
};

const entrySchema = z.object({
  class_subject_allocation_id: z.string().min(1, "Choose a subject allocation"),
  teacher_id: z.string().min(1, "Choose a teacher"),
  day_of_week: z.coerce.number().int().min(1).max(7),
  period: z.coerce.number().int().min(1, "Period must be at least 1").max(100),
  start_time: z.string().min(1, "Start time is required"),
  end_time: z.string().min(1, "End time is required"),
  venue: z.string().trim().max(200, "Venue is too long").optional().or(z.literal("")),
  notes: z.string().trim().max(500, "Notes are too long").optional().or(z.literal("")),
}).superRefine((value, context) => {
  if (value.end_time && value.start_time && timeToMinutes(value.end_time) <= timeToMinutes(value.start_time)) {
    context.addIssue({
      code: "custom",
      path: ["end_time"],
      message: "End time must be after start time",
    });
  }
});

const teacherLabel = (teacher) =>
  labelOrId([teacher.first_name, teacher.last_name].filter(Boolean).join(" "), teacher.id);

export default function TimetableEntryFormDialog({ timetable, entry = null, onClose }) {
  const editing = Boolean(entry);
  const queryClient = useQueryClient();
  const {
    register, handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      class_subject_allocation_id: entry?.class_subject_allocation_id || "",
      teacher_id: entry?.teacher_id || "",
      day_of_week: entry?.day_of_week || 1,
      period: entry?.period || 1,
      start_time: entry ? String(entry.start_time).slice(0, 5) : "",
      end_time: entry ? String(entry.end_time).slice(0, 5) : "",
      venue: entry?.venue || "",
      notes: entry?.notes || "",
    },
  });

  // Allocations are filtered to this timetable's class and academic year;
  // the backend remains authoritative for membership and for the
  // teacher's whole-period assignment coverage.
  // Both pickers page through every record (100/request, capped) instead
  // of silently offering only the first page — valid teachers beyond the
  // first 100 must remain selectable. Partial caps degrade to the loaded
  // rows; the backend still validates every submission.
  const offeringsQuery = useQuery({
    queryKey: ["scheduling", "offerings", timetable.class_id, timetable.academic_year_id],
    queryFn: () => fetchAllPages((params) => teachingApi.offerings({
      ...params, class_id: timetable.class_id, academic_year_id: timetable.academic_year_id,
    })),
  });
  const offerings = offeringsQuery.data?.rows ?? [];

  const teachersQuery = useQuery({
    queryKey: ["scheduling", "teachers"],
    queryFn: () => fetchAllPages((params) => teachingApi.teachers(params)),
  });
  const teachers = teachersQuery.data?.rows ?? [];

  const mutation = useMutation({
    mutationFn: (values) => schedulingApi.saveTimetableEntry(timetable.id, {
      class_subject_allocation_id: values.class_subject_allocation_id,
      teacher_id: values.teacher_id,
      day_of_week: Number(values.day_of_week),
      period: Number(values.period),
      start_time: values.start_time,
      end_time: values.end_time,
      venue: values.venue?.trim() || null,
      notes: values.notes?.trim() || null,
    }),
    onSuccess: async () => {
      await invalidateTimetableQueries(queryClient, timetable.id);
      onClose();
    },
  });

  return (
    <Dialog
      title={editing ? "Edit timetable entry" : "Add timetable entry"}
      description={editing
        ? "This slot (day and period) is fixed for an existing entry."
        : "Saving to a day/period that already has an entry replaces that entry."}
      onClose={mutation.isPending ? undefined : onClose}
      busy={mutation.isPending}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={handleSubmit((values) => {
          if (mutation.isPending) return;
          mutation.mutate(values);
        })}
      >
        {mutation.error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {mutation.error.message || "Unable to save this entry. Please try again."}
          </p>
        )}

        <FormField label="Subject allocation" htmlFor="entry-allocation" required error={errors.class_subject_allocation_id?.message}>
          <select id="entry-allocation" className="input-field" disabled={mutation.isPending || offeringsQuery.isLoading} {...register("class_subject_allocation_id")}>
            <option value="">{offeringsQuery.isLoading ? "Loading allocations…" : "Choose a subject…"}</option>
            {offerings.map((offering) => (
              <option key={offering.id} value={offering.id}>
                {labelOrId(offering.subject_name, offering.subject_id)}
                {offering.subject_code ? ` (${offering.subject_code})` : ""}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Teacher" htmlFor="entry-teacher" required error={errors.teacher_id?.message}
          helpText="The teacher must hold an effective assignment to this allocation for the whole timetable period.">
          <select id="entry-teacher" className="input-field" disabled={mutation.isPending || teachersQuery.isLoading} {...register("teacher_id")}>
            <option value="">{teachersQuery.isLoading ? "Loading teachers…" : "Choose a teacher…"}</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>{teacherLabel(teacher)}</option>
            ))}
          </select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Day of week" htmlFor="entry-day" required error={errors.day_of_week?.message}>
            <select id="entry-day" className="input-field" disabled={mutation.isPending || editing} {...register("day_of_week")}>
              {WEEKDAY_LABELS.map((label, index) => (
                <option key={label} value={index + 1}>{label}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Period" htmlFor="entry-period" required error={errors.period?.message}>
            <input id="entry-period" type="number" min="1" max="100" className="input-field" disabled={mutation.isPending || editing} {...register("period")} />
          </FormField>
          <FormField label="Start time" htmlFor="entry-start" required error={errors.start_time?.message}>
            <input id="entry-start" type="time" className="input-field" disabled={mutation.isPending} {...register("start_time")} />
          </FormField>
          <FormField label="End time" htmlFor="entry-end" required error={errors.end_time?.message}>
            <input id="entry-end" type="time" className="input-field" disabled={mutation.isPending} {...register("end_time")} />
          </FormField>
        </div>

        <FormField label="Venue" htmlFor="entry-venue" error={errors.venue?.message}>
          <input id="entry-venue" type="text" maxLength="200" className="input-field" disabled={mutation.isPending} {...register("venue")} />
        </FormField>
        <FormField label="Notes" htmlFor="entry-notes" error={errors.notes?.message}>
          <textarea id="entry-notes" rows="2" maxLength="500" className="input-field" disabled={mutation.isPending} {...register("notes")} />
        </FormField>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary justify-center" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary justify-center" disabled={mutation.isPending} aria-busy={mutation.isPending || undefined}>
            {mutation.isPending ? "Saving…" : editing ? "Save entry" : "Add entry"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
