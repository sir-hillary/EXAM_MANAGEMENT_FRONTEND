import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Dialog, ErrorMessage, Pagination } from "../academic/AcademicCommon.jsx";
import { academicApi } from "../../api/academic.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import { examinationSchemas } from "./examinationSchemas.js";
import { examinationPageParams, rowsOf, shortId, useExaminationMutation } from "./examinationUtils.js";

export function SearchablePicker({ label, value, onChange, queryKey, load, textOf, enabled = true, includeOption = () => true }) {
  const [search, setSearch] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [selected, setSelected] = useState(null);
  const query = useQuery({
    queryKey: ["examinations", "picker", queryKey, search, pageNumber],
    queryFn: () => load(examinationPageParams(pageNumber, search)),
    enabled,
  });
  const options = rowsOf(query.data);
  const selectedIsVisible = options.some((item) => item.id === value);
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700">
        Search {label.toLowerCase()}
        <input className="input-field mt-1" value={search} maxLength={120} disabled={!enabled}
          onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Select {label.toLowerCase()}
        <select className="input-field mt-1" value={value || ""} disabled={!enabled || query.isLoading}
          onChange={(event) => {
            const item = options.find((option) => option.id === event.target.value);
            setSelected(item || null);
            onChange(event.target.value, item || null);
          }}>
          <option value="">Choose…</option>
          {value && !selectedIsVisible && <option value={value}>{selected?.id === value ? textOf(selected) : `Selected record (${shortId(value)})`}</option>}
          {options.filter(includeOption).map((item) => <option key={item.id} value={item.id}>{textOf(item)}</option>)}
        </select>
      </label>
      {query.isLoading && <p role="status" className="text-sm text-slate-500">Loading {label.toLowerCase()}…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && options.filter(includeOption).length === 0 && <p className="text-sm text-slate-500">No matching records.</p>}
      {query.data?.meta && <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />}
    </div>
  );
}

function TextField({ name, label, register, errors, ...props }) {
  return (
    <div>
      <label htmlFor={`exam-${name}`} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <input id={`exam-${name}`} className="input-field" {...register(name)} {...props} />
      {errors[name] && <p role="alert" className="mt-1 text-sm text-red-700">{errors[name].message}</p>}
    </div>
  );
}

export function ExaminationForm({ record, onClose }) {
  const editing = Boolean(record);
  const [selectedTerm, setSelectedTerm] = useState(null);
  const termQuery = useQuery({
    queryKey: ["academic", "term", record?.term_id],
    queryFn: () => academicApi.term(record.term_id),
    enabled: editing,
  });
  const mutation = useExaminationMutation(editing ? "Examination updated." : "Draft examination created.");
  const { register, handleSubmit, control, setValue, setError, formState: { errors } } = useForm({
    resolver: zodResolver(editing ? examinationSchemas.update : examinationSchemas.create),
    defaultValues: {
      academic_year_id: record?.academic_year_id ?? "",
      term_id: record?.term_id ?? "",
      title: record?.title ?? "",
      starts_on: record?.starts_on ?? "",
      ends_on: record?.ends_on ?? "",
    },
  });
  const yearId = useWatch({ control, name: "academic_year_id" });
  const termId = useWatch({ control, name: "term_id" });
  const term = selectedTerm ?? termQuery.data?.data;
  const checkTermDates = (body) => {
    for (const field of ["starts_on", "ends_on"]) {
      const date = body[field];
      if (date && term && (date < term.starts_on || date > term.ends_on)) {
        setError(field, { message: "Examination dates must fall within the selected term." });
        return false;
      }
    }
    return true;
  };
  const submit = (body) => {
    if (!checkTermDates(body)) return;
    mutation.mutate(
      () => editing
        ? examinationsApi.update(record.id, { title: body.title, starts_on: body.starts_on, ends_on: body.ends_on })
        : examinationsApi.create(body),
      { onSuccess: onClose },
    );
  };
  return (
    <Dialog title={editing ? "Edit examination" : "Create examination"} onClose={onClose} busy={mutation.isPending}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        {!editing && <>
          <input type="hidden" {...register("academic_year_id")} />
          <SearchablePicker label="Academic year" value={yearId}
            queryKey="years" load={(params) => academicApi.years(params)}
            textOf={(item) => `${item.code} · ${item.name} · ${item.status}`}
            includeOption={(item) => item.status !== "CLOSED"}
            onChange={(value) => {
              setValue("academic_year_id", value, { shouldValidate: true });
              setValue("term_id", "", { shouldValidate: true });
              setSelectedTerm(null);
            }} />
          {errors.academic_year_id && <p role="alert" className="text-sm text-red-700">{errors.academic_year_id.message}</p>}
          <input type="hidden" {...register("term_id")} />
          <SearchablePicker label="Academic term" value={termId} enabled={Boolean(yearId)}
            queryKey={["terms", yearId]} load={(params) => academicApi.terms(yearId, params)}
            textOf={(item) => `${item.name} · ${item.starts_on} to ${item.ends_on} · ${item.status}`}
            onChange={(value, item) => {
              setValue("term_id", value, { shouldValidate: true });
              setSelectedTerm(item);
            }} />
          {!yearId && <p className="text-sm text-slate-600">Select an academic year before choosing a term.</p>}
          {errors.term_id && <p role="alert" className="text-sm text-red-700">{errors.term_id.message}</p>}
        </>}
        {editing && termQuery.isLoading && <p role="status">Loading term boundaries…</p>}
        {editing && termQuery.isError && <ErrorMessage error={termQuery.error} />}
        <TextField name="title" label="Examination title" register={register} errors={errors} maxLength={200} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="starts_on" label="Start date (optional)" register={register} errors={errors} type="date" />
          <TextField name="ends_on" label="End date (optional)" register={register} errors={errors} type="date" />
        </div>
        <p className="text-xs text-slate-600">Dates, when supplied, must fall within the selected term. Examination code and question-count fields are not part of the backend contract.</p>
        <ErrorMessage error={mutation.error} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={mutation.isPending || (editing && (termQuery.isLoading || termQuery.isError))}>
            {mutation.isPending ? "Saving…" : "Save examination"}
          </button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}

export function ConfirmAction({ title, description, action, onClose, onSuccess }) {
  const mutation = useExaminationMutation(`${title} completed.`);
  return (
    <Dialog title={title} onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-700">{description}</p>
      <ErrorMessage error={mutation.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={mutation.isPending} onClick={() => mutation.mutate(action, { onSuccess })}>
          {mutation.isPending ? "Saving…" : "Confirm"}
        </button>
        <button className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  );
}

export function StatusBadge({ status }) {
  const style = status === "ACTIVE" ? "bg-emerald-100 text-emerald-800"
    : status === "CLOSED" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-900";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
