import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Dialog from "../../components/ui/Dialog.jsx";
import FormField from "../../components/ui/FormField.jsx";
import { schedulingApi } from "../../api/scheduling.api.js";
import { academicApi } from "../../api/academic.api.js";
import { fetchAllPages, invalidateTimetableQueries, labelOrId } from "./scheduling.utils.js";

const dateRangeSchema = (editing) =>
  z.object({
    class_id: editing ? z.string().optional() : z.string().min(1, "Choose a class"),
    term_id: editing ? z.string().optional() : z.string().min(1, "Choose a term"),
    effective_from: z.string().min(1, "Effective from is required"),
    openEnded: z.boolean(),
    effective_to: z.string().optional(),
  }).superRefine((value, context) => {
    if (!value.openEnded && !value.effective_to) {
      context.addIssue({
        code: "custom",
        path: ["effective_to"],
        message: "Effective to is required unless the timetable is open-ended",
      });
    }
    if (!value.openEnded && value.effective_to && value.effective_to < value.effective_from) {
      context.addIssue({
        code: "custom",
        path: ["effective_to"],
        message: "Effective to must be on or after effective from",
      });
    }
  });

function MutationError({ error }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      {error.message || "Unable to save. Please try again."}
    </p>
  );
}

export default function TimetableFormDialog({ timetable = null, onClose }) {
  const editing = Boolean(timetable);
  const queryClient = useQueryClient();
  const {
    register, handleSubmit, control, setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(dateRangeSchema(editing)),
    defaultValues: {
      class_id: timetable?.class_id || "",
      term_id: timetable?.term_id || "",
      effective_from: timetable?.effective_from || "",
      openEnded: !timetable?.effective_to,
      effective_to: timetable?.effective_to || "",
    },
  });
  const watchedClassId = useWatch({ control, name: "class_id" });
  const openEnded = useWatch({ control, name: "openEnded" });
  // Local mirror drives the dependent term lookup explicitly.
  const [selectedClassId, setSelectedClassId] = useState(timetable?.class_id || "");
  const effectiveClassId = editing ? timetable.class_id : (selectedClassId || watchedClassId || "");

  const classesQuery = useQuery({
    queryKey: ["scheduling", "classes", "labels"],
    queryFn: () => fetchAllPages((params) => schedulingApi.classes(params)),
    enabled: !editing,
  });
  const classes = classesQuery.data?.rows ?? [];
  const selectedClass = classes.find((klass) => klass.id === effectiveClassId);
  const academicYearId = editing ? timetable.academic_year_id : selectedClass?.academic_year_id;

  const termsQuery = useQuery({
    queryKey: ["scheduling", "terms", academicYearId],
    queryFn: () => academicApi.terms(academicYearId, { page: 1, limit: 100 }),
    enabled: Boolean(academicYearId) && !editing,
  });
  const terms = Array.isArray(termsQuery.data?.data) ? termsQuery.data.data : [];

  const mutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        effective_from: values.effective_from,
        effective_to: values.openEnded ? null : values.effective_to || null,
      };
      if (editing) {
        if (typeof timetable.revision === "string") payload.expected_revision = timetable.revision;
        return schedulingApi.updateTimetable(timetable.id, payload);
      }
      return schedulingApi.createTimetable({
        class_id: values.class_id,
        term_id: values.term_id,
        ...payload,
      });
    },
    onError: error => {
      if (editing && error.status === 409) return invalidateTimetableQueries(queryClient, timetable.id);
    },
    onSuccess: async () => {
      await invalidateTimetableQueries(queryClient, timetable?.id);
      onClose();
    },
  });

  return (
    <Dialog
      title={editing ? "Edit effective dates" : "Create class timetable"}
      description={editing
        ? "Changing the effective window revalidates every entry against the new period before anything is saved."
        : "One timetable exists per class and term. The term must belong to the class’s academic year."}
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
        <MutationError error={mutation.error} />

        {!editing && (
          <>
            <FormField label="Class" htmlFor="timetable-class" required error={errors.class_id?.message}>
              <select
                id="timetable-class"
                className="input-field"
                disabled={mutation.isPending}
                {...register("class_id")}
                onChange={(event) => {
                  setSelectedClassId(event.target.value);
                  setValue("term_id", "");
                }}
              >
                <option value="">Choose a class…</option>
                {classes.map((klass) => (
                  <option key={klass.id} value={klass.id}>{labelOrId(klass.name, klass.id)}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Term" htmlFor="timetable-term" required error={errors.term_id?.message}>
              <select id="timetable-term" className="input-field" disabled={!selectedClassId || mutation.isPending} {...register("term_id")}>
                <option value="">{termsQuery.isLoading ? "Loading terms…" : "Choose a term…"}</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>{labelOrId(term.name, term.id)}</option>
                ))}
              </select>
            </FormField>
          </>
        )}

        <FormField label="Effective from" htmlFor="timetable-effective-from" required error={errors.effective_from?.message}>
          <input id="timetable-effective-from" type="date" className="input-field" disabled={mutation.isPending} {...register("effective_from")} />
        </FormField>

        <label className="flex min-h-9 items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" disabled={mutation.isPending} {...register("openEnded")} />
          Open-ended (no end date)
        </label>

        {!openEnded && (
          <FormField label="Effective to" htmlFor="timetable-effective-to" error={errors.effective_to?.message}>
            <input id="timetable-effective-to" type="date" className="input-field" disabled={mutation.isPending} {...register("effective_to")} />
          </FormField>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary justify-center" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary justify-center" disabled={mutation.isPending} aria-busy={mutation.isPending || undefined}>
            {mutation.isPending ? "Saving…" : editing ? "Save dates" : "Create timetable"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
