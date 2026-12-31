import ManagementDirectory, { RecordState } from "./ManagementDirectory";
import { CalendarDays, CalendarRange, Layers, GraduationCap, School, Users } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import DataTable from "../../components/ui/DataTable";
import { academicApi } from "../../api/academic.api.js";
import { schemas } from "./academicSchemas.js";
import { ConfirmAction, Dialog, ErrorMessage, Field, Pagination, RecordPicker } from "./AcademicCommon";
import { useAcademicMutation } from "./useAcademicMutation.js";
import LearnerDetail from "./LearnerDetail";

const icons = { years: CalendarDays, terms: CalendarRange, divisions: Layers, grades: GraduationCap, classes: School, learners: Users };
const hints = {
  years: "Set the school calendar and manage year transitions.",
  terms: "Select an academic year to manage its term dates.",
  divisions: "Organize grade levels into school divisions.",
  grades: "Select a division to manage grade levels and their order.",
  classes: "Review class sizes and placements. A class can stand alone or include a stream in its name.",
  learners: "Find a learner to review their profile and placement history.",
};

const configs = {
  years: { label: "Academic years", single: "year", detail: "year", create: "createYear", update: "updateYear", fields: ["code", "name", "starts_on", "ends_on"] },
  terms: { label: "Academic terms", single: "term", detail: "term", create: "createTerm", update: "updateTerm", fields: ["term_number", "name", "starts_on", "ends_on"], parent: "years" },
  divisions: { label: "Divisions", single: "division", detail: "division", create: "createDivision", update: "updateDivision", fields: ["code", "name"] },
  grades: { label: "Grade levels", single: "grade level", detail: "grade", create: "createGrade", update: "updateGrade", fields: ["code", "name", "display_order"], parent: "divisions" },
  classes: { label: "Classes", single: "class", detail: "class", create: "createClass", update: "updateClass", fields: ["name", "capacity"] },
  learners: { label: "Learners", single: "learner", detail: "learner", create: "createLearner", update: "updateLearner", fields: ["admission_number", "first_name", "last_name", "date_of_birth"] },
};

const labels = {
  code: "Code", name: "Name", starts_on: "Start date", ends_on: "End date",
  term_number: "Term number", display_order: "Display order", capacity: "Capacity (optional)",
  admission_number: "Admission number", first_name: "First name", last_name: "Last name",
  date_of_birth: "Date of birth (optional)",
};

function EditForm({ kind, row, parentId, onClose, onSaved }) {
  const config = configs[kind];
  const [division, setDivision] = useState("");
  const schema = kind === "classes" ? schemas[row ? "classEdit" : "classCreate"] : schemas[kind];
  const defaults = Object.fromEntries(config.fields.map((field) => [field, field === "date_of_birth" ? (row?.[field] || "").slice(0, 10) : row?.[field] ?? ""]));
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema), defaultValues: { ...defaults, academic_year_id: "", grade_level_id: "" },
  });
  const mutation = useAcademicMutation(() => { onSaved(`${config.single} saved.`); onClose(); });
  const submit = (body) => mutation.mutate(() => row
    ? academicApi[config.update](row.id, body)
    : config.parent ? academicApi[config.create](parentId, body) : academicApi[config.create](body));

  return (
    <Dialog title={`${row ? "Edit" : "Create"} ${config.single}`} onClose={onClose} busy={mutation.isPending}>
      <form className="space-y-4" onSubmit={handleSubmit(submit)} noValidate>
        {kind === "classes" && !row && <>
          <Controller name="academic_year_id" control={control} render={({ field }) =>
            <RecordPicker label="Academic year" kind="years" value={field.value} onChange={field.onChange} />} />
          {errors.academic_year_id && <p role="alert" className="text-red-700">{errors.academic_year_id.message}</p>}
          <RecordPicker label="Division" kind="divisions" value={division} onChange={(value) => { setDivision(value); setValue("grade_level_id", ""); }} />
          <Controller name="grade_level_id" control={control} render={({ field }) =>
            <RecordPicker label="Grade level" kind="grades" parentId={division} value={field.value} onChange={field.onChange} />} />
          {errors.grade_level_id && <p role="alert" className="text-red-700">{errors.grade_level_id.message}</p>}
        </>}
        {config.fields.map((field) => (
          <Field key={field} name={field} label={labels[field]} register={register} errors={errors}
            type={field.endsWith("_on") || field === "date_of_birth" ? "date" : ["term_number", "display_order", "capacity"].includes(field) ? "number" : "text"}
            {...(["term_number", "display_order", "capacity"].includes(field) ? { min: 1, step: 1 } : {})}
            {...(["code", "name", "admission_number", "first_name", "last_name"].includes(field) ? { maxLength: field === "code" ? 50 : field === "name" ? 150 : 100 } : {})} />
        ))}
        <ErrorMessage error={mutation.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}

function ClassLearners({ id }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const query = useQuery({ queryKey: ["academic", "class-learners", id, page, search], queryFn: () => academicApi.classLearners(id, { page, limit: 20, search }) });
  return <section className="space-y-3">
    <h3 className="font-semibold">Current learners</h3>
    <label className="block">Search current learners<input className="input-field mt-1" value={search} maxLength={120} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
    {query.isLoading && <p>Loading learners…</p>}
    <ErrorMessage error={query.error} />
    {query.isSuccess && <>
      <DataTable data={query.data.data} columns={[
        { key: "admission_number", header: "Admission" },
        { key: "first_name", header: "First name" },
        { key: "last_name", header: "Last name" },
        { key: "starts_on", header: "Placement start" },
      ]} emptyMessage="No current learners." />
      <Pagination meta={query.data.meta} page={page} setPage={setPage} />
    </>}
  </section>;
}

function Detail({ kind, id, parentRecord, onClose, onEdit, onAction, onSaved }) {
  const config = configs[kind];
  const query = useQuery({ queryKey: ["academic", "detail", kind, id], queryFn: () => academicApi[config.detail](id) });
  if (kind === "learners") return <LearnerDetail id={id} onClose={onClose} onEdit={onEdit} onSaved={onSaved} />;
  const row = query.data?.data;
  const closed = row?.status === "CLOSED";
  const editBlocked = closed || (kind === "terms" && (!parentRecord || parentRecord.status === "CLOSED"));
  return (
    <Dialog title={`${config.single} details`} onClose={onClose}>
      {query.isLoading && <p>Loading details…</p>}
      <ErrorMessage error={query.error} />
      {row && <>
        <dl className="grid gap-3 sm:grid-cols-2">
          {[...config.fields, ...(row.status ? ["status"] : ["is_active"]), ...(kind === "classes" ? ["academic_year_code", "grade_name", "division_code"] : [])].map((field) => (
            <div key={field}><dt className="text-xs font-medium uppercase text-gray-600">{labels[field] || field.replaceAll("_", " ")}</dt>
              <dd>{typeof row[field] === "boolean" ? (row[field] ? "Active" : "Inactive") : row[field] ?? "—"}</dd></div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          {!editBlocked && <button className="btn-secondary" onClick={() => onEdit(row)}>Edit</button>}
          {["years", "terms"].includes(kind) && !closed && <>
            {row.status === "PLANNED" && (kind !== "terms" || parentRecord?.status === "ACTIVE") &&
              <button className="btn-secondary" onClick={() => onAction(row, "activate")}>Activate</button>}
            <button className="btn-danger" onClick={() => onAction(row, "close")}>Close</button>
          </>}
          {["divisions", "grades", "classes"].includes(kind) &&
            <button className={row.is_active ? "btn-danger" : "btn-secondary"} onClick={() => onAction(row, row.is_active ? "deactivate" : "activate")}>
              {row.is_active ? "Deactivate" : "Activate"}
            </button>}
        </div>
        {editBlocked && <p className="text-gray-700">{kind === "terms" && !parentRecord
          ? "Year details must load before this term can be edited."
          : "Closed records and terms in closed years cannot be edited; closed records cannot be reopened."}</p>}
        {kind === "classes" && <ClassLearners id={id} />}
      </>}
      <button className="btn-secondary" onClick={onClose}>Close details</button>
    </Dialog>
  );
}

export function RecordList({ kind, onSaved, initialParent = "" }) {
  const layout = useState(true);
  const config = configs[kind];
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [parent, setParent] = useState(initialParent);
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState(null);
  const [action, setAction] = useState(null);
  const parentQuery = useQuery({
    queryKey: ["academic", "parent", config.parent, parent],
    queryFn: () => academicApi[config.parent === "years" ? "year" : "division"](parent),
    enabled: Boolean(config.parent && parent),
  });
  const params = { page, limit: 20, search };
  if (status) params[["years", "terms"].includes(kind) ? "status" : "is_active"] = status;
  if (kind === "classes" && yearFilter) params.academic_year_id = yearFilter;
  if (kind === "classes" && gradeFilter) params.grade_level_id = gradeFilter;
  const query = useQuery({
    queryKey: ["academic", "list", kind, parent, params],
    queryFn: () => config.parent ? academicApi[kind](parent, params) : academicApi[kind](params),
    enabled: !config.parent || Boolean(parent),
  });
  const parentRecord = parentQuery.data?.data;
  const canCreate = !config.parent || (parentRecord && (kind === "terms" ? parentRecord.status !== "CLOSED" : parentRecord.is_active));
  const columns = kind === "learners"
    ? [{ key: "admission_number", header: "Admission" }, { key: "first_name", header: "First name" }, { key: "last_name", header: "Last name" }]
    : [{ key: kind === "terms" ? "term_number" : "code", header: kind === "terms" ? "Number" : kind === "classes" ? "Year" : "Code", render: (row) => kind === "classes" ? row.academic_year_code : kind === "terms" ? row.term_number : row.code },
      { key: "name", header: "Name" }, ...(kind === "classes" ? [{ key: "grade_name", header: "Grade" }, { key: "active_learner_count", header: "Learners" }] : [])];
  columns.push({ key: "state", header: "Status", render: (row) => <RecordState value={row.status || (row.is_active ? "Active" : "Inactive")} /> });
  if (kind === "years" || kind === "terms") {
    columns.splice(2, 0, { key: "starts_on", header: "Start date" }, { key: "ends_on", header: "End date" });
  }
  const runAction = () => {
    const { row, verb } = action;
    if (kind === "years" || kind === "terms") return academicApi[kind === "years" ? "yearAction" : "termAction"](row.id, verb);
    if (kind === "learners") return academicApi.deactivateLearner(row.id);
    return academicApi[config.update](row.id, { is_active: verb === "activate" });
  };
  return (
    <div className="management-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-semibold">{config.label}</h2>
        <p className="mt-1 text-sm text-slate-600">{hints[kind]}</p></div>
        <button className="btn-primary" disabled={!canCreate} onClick={() => setEdit({ create: true })}>Create {config.single}</button>
      </div>
      {config.parent && <RecordPicker label={kind === "terms" ? "Academic year" : "Division"} kind={config.parent} selectedRecord={parentRecord} value={parent} onChange={(value) => { setParent(value); setPage(1); }} />}
      <ErrorMessage error={parentQuery.error} />
      {parentRecord && !canCreate && <p className="text-gray-700">{kind === "terms" ? "Terms cannot be added to a closed year." : "Grades cannot be added to an inactive division."}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Search {config.label.toLowerCase()}<input className="input-field mt-1" value={search} maxLength={120} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        {["years", "terms", "classes", "learners"].includes(kind) && <label>Status
          <select className="input-field mt-1" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All</option>
            {["years", "terms"].includes(kind)
              ? ["PLANNED", "ACTIVE", "CLOSED"].map((item) => <option key={item} value={item}>{item}</option>)
              : <><option value="true">Active</option><option value="false">Inactive</option></>}
          </select>
        </label>}
      </div>
      {kind === "classes" && <div className="grid gap-3 md:grid-cols-3">
        <RecordPicker label="Filter academic year" kind="years" value={yearFilter} onChange={(value) => { setYearFilter(value); setPage(1); }} />
        <RecordPicker label="Grade division" kind="divisions" value={divisionFilter} onChange={(value) => { setDivisionFilter(value); setGradeFilter(""); setPage(1); }} />
        <RecordPicker label="Filter grade level" kind="grades" parentId={divisionFilter} value={gradeFilter} onChange={(value) => { setGradeFilter(value); setPage(1); }} />
      </div>}
      {config.parent && !parent && <p className="rounded-md bg-blue-50 p-3 text-blue-900">Select a {kind === "terms" ? "year" : "division"} to view records.</p>}
      {query.isLoading && <p>Loading {config.label.toLowerCase()}…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && <>
        <ManagementDirectory layout={layout} meta={query.data.meta} icon={icons[kind]} primary={kind === "learners" ? "admission_number" : "name"}
          showCapacity={kind === "classes"}
          reset={(search || status || yearFilter || divisionFilter || gradeFilter) && (() => {
            setSearch(""); setStatus(""); setYearFilter(""); setDivisionFilter(""); setGradeFilter(""); setPage(1);
          })}
          columns={columns} data={query.data.data} actions={(row) => <button className="btn-secondary" onClick={() => setDetail(row.id)}>View details</button>} />
        <Pagination meta={query.data.meta} page={page} setPage={setPage} />
      </>}
      {detail && <Detail kind={kind} id={detail} parentRecord={parentRecord} onClose={() => setDetail(null)}
        onEdit={(row) => { setDetail(null); setEdit({ row }); }}
        onAction={(row, verb) => { setDetail(null); setAction({ row, verb }); }}
        onSaved={onSaved} />}
      {edit && <EditForm kind={kind} row={edit.row} parentId={parent} onClose={() => setEdit(null)} onSaved={onSaved} />}
      {action && <ConfirmAction title={`${action.verb} ${config.single}`} description={action.verb === "close"
        ? `Close this ${config.single}? Closed records cannot be reopened.${kind === "years" ? " Active placements must first be closed or transferred." : ""}`
        : `${action.verb === "activate" ? "Activate" : "Deactivate"} this ${config.single}? The server will enforce its existing constraints.`}
        run={runAction} onClose={() => setAction(null)} onSuccess={() => { setAction(null); onSaved(`${config.single} action completed.`); }} />}
    </div>
  );
}

export default function AcademicAdmin({ section, division }) {
  const [kind, setKind] = useState(["grades", "classes", "divisions"].includes(section) ? section : "years");
  const initialParent = kind === "grades" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(division) ? division : "";
  const [message, setMessage] = useState("");
  return (
    <div className="management-home mx-auto max-w-7xl space-y-5">
      <header><p className="text-xs font-bold uppercase tracking-widest text-teal-700">School structure</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Academic administration</h1>
        <p className="mt-1 text-gray-600">Manage academic structure, learner profiles and placements.</p></header>
      {message && <div role="status" className="rounded-md bg-green-50 p-3 text-green-800">{message}</div>}
      <nav aria-label="Academic administration sections" className="management-nav academic-nav">
        {Object.entries(configs).map(([key, config]) => { const Icon = icons[key]; return <button key={key} aria-current={kind === key ? "page" : undefined} onClick={() => { setKind(key); setMessage(""); }}><Icon size={17} aria-hidden="true" />{config.label}</button>; })}
      </nav>
      <RecordList key={kind} kind={kind} initialParent={initialParent} onSaved={setMessage} />
    </div>
  );
}
