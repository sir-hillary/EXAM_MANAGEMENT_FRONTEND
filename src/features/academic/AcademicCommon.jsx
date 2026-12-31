import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { academicApi } from "../../api/academic.api.js";
import { useAcademicMutation } from "./useAcademicMutation.js";
import Dialog from "../../components/ui/Dialog.jsx";
import Pagination from "../../components/ui/Pagination.jsx";

// Shared implementations promoted to src/components/ui (Stage 3
// consolidation); re-exported here so existing AcademicCommon
// consumers keep working unchanged.
export { Dialog, Pagination };

export function ErrorMessage({ error }) {
  return error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-red-800">{error.message || "Request failed"}</p> : null;
}



const labelFor = (item) => item.admission_number
  ? `${item.first_name} ${item.last_name} (${item.admission_number})`
  : [item.name, item.academic_year_code, item.grade_code, item.code].filter(Boolean).join(" · ");

// Each picker searches the server and pages independently, so large schools are not truncated.
export function RecordPicker({ label, kind, value, onChange, parentId, selectedRecord, disabled = false }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const enabled = !disabled && (kind !== "grades" || Boolean(parentId));
  const query = useQuery({
    queryKey: ["academic", "picker", kind, parentId, search, page],
    queryFn: () => kind === "grades"
      ? academicApi.grades(parentId, { page, limit: 20, search })
      : academicApi[kind]({ page, limit: 20, search }),
    enabled,
  });
  const options = query.data?.data ?? [];
  const current = selectedRecord?.id === value ? selectedRecord : selected;
  const visibleSelected = options.some((item) => item.id === value);
  return (
    <fieldset className="space-y-1 rounded-md border border-gray-200 p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">{label}</legend>
      {kind === "grades" && !parentId ? <p className="text-gray-600">Select a division first.</p> : <>
        <label className="block text-xs text-gray-700">
          Search {label.toLowerCase()}
          <input className="input-field mt-1" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <label className="block text-xs text-gray-700">
          Select {label.toLowerCase()}
          <select className="input-field mt-1" value={value || ""} onChange={(event) => {
            const item = options.find((option) => option.id === event.target.value);
            setSelected(item || null);
            onChange(event.target.value, item || null);
          }}>
            <option value="">Select…</option>
            {value && !visibleSelected && <option value={value}>{current?.id === value ? labelFor(current) : value}</option>}
            {options.map((item) => <option key={item.id} value={item.id}>{labelFor(item)}</option>)}
          </select>
        </label>
        {query.isLoading && <p>Loading options…</p>}
        <ErrorMessage error={query.error} />
        {query.isSuccess && options.length === 0 && <p className="text-gray-600">No matching records.</p>}
        <Pagination meta={query.data?.meta} page={page} setPage={setPage} />
      </>}
    </fieldset>
  );
}

export function Field({ label, name, register, errors, type = "text", ...props }) {
  const id = `academic-field-${name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium text-gray-800">{label}</label>
      {type === "textarea"
        ? <textarea id={id} className="input-field" {...register(name)} {...props} />
        : <input id={id} className="input-field" type={type} {...register(name)} {...props} />}
      {errors[name] && <p role="alert" className="mt-1 text-sm text-red-700">{errors[name].message}</p>}
    </div>
  );
}

export function ConfirmAction({ title, description, run, onClose, onSuccess }) {
  const mutation = useAcademicMutation(onSuccess);
  return (
    <Dialog title={title} onClose={onClose} busy={mutation.isPending}>
      <p>{description}</p>
      <ErrorMessage error={mutation.error} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={mutation.isPending} onClick={() => mutation.mutate(run)}>
          {mutation.isPending ? "Saving…" : "Confirm"}
        </button>
        <button className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  );
}
