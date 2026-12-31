import ManagementDirectory, { RecordState } from "../academic/ManagementDirectory";
import { TeacherInvitations } from "./TeacherInvitations";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { BookOpen, GraduationCap, Link2, Plus, Search } from "lucide-react";
import DataTable from "../../components/ui/DataTable.jsx";
import { Dialog, ErrorMessage, Pagination } from "../academic/AcademicCommon.jsx";
import { academicApi } from "../../api/academic.api.js";
import { teachingApi } from "../../api/teaching.api.js";
import { teachingSchemas } from "./teachingSchemas.js";

const PAGE_SIZE = 20;
const pageParams = (page, search) => ({ page, limit: PAGE_SIZE, ...(search ? { search } : {}) });
const getRows = (result) => result?.data ?? [];
const statusLabel = (active) => <RecordState value={active ? "Active" : "Inactive"} />;
const nameOf = (teacher) => `${teacher.first_name} ${teacher.last_name}`;
const shortId = (id) => id ? id.slice(0, 8) : "—";

function useTeachingMutation(mutationFn, successMessage) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["teaching"] });
      toast.success(successMessage);
    },
    onError: (error) => toast.error(error?.message || "The request could not be completed."),
  });
}

function SubjectDetail({ subject, onClose }) {
  const query = useQuery({
    queryKey: ["teaching", "subject", subject.id],
    queryFn: () => teachingApi.subject(subject.id),
  });
  const row = query.data?.data ?? subject;
  return <FormDialog title="Subject details" onClose={onClose}>
    {query.isLoading && <p role="status">Loading subject details…</p>}
    <ErrorMessage error={query.error} />
    {query.isSuccess && <dl className="grid gap-3 sm:grid-cols-2">
      <DetailItem label="Code" value={row.code} />
      <DetailItem label="Name" value={row.name} />
      <DetailItem label="Status" value={statusLabel(row.is_active)} />
      <DetailItem label="Created" value={row.created_at ? new Date(row.created_at).toLocaleDateString() : "—"} />
    </dl>}
    <button className="btn-secondary" onClick={onClose}>Close</button>
  </FormDialog>;
}

function SearchBox({ value, onChange, label = "Search" }) {
  return (
    <label className="block min-w-0 text-sm font-medium text-slate-700">
      {label}
      <span className="relative mt-1 block">
        <Search aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input-field pl-9" value={value} maxLength={120} onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  );
}

function PagedSelect({ label, value, onChange, queryKey, load, textOf, disabled = false, required = false, includeOption = () => true }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["teaching", "picker", queryKey, search, page],
    queryFn: () => load(pageParams(page, search)),
    enabled: !disabled,
  });
  const rows = getRows(query.data);
  const hasSelection = value && !rows.some((row) => row.id === value);
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700">
        {label}{required && <span aria-hidden="true"> *</span>}
        <input
          className="input-field mt-1"
          aria-label={`Search ${label.toLowerCase()}`}
          value={search}
          maxLength={120}
          disabled={disabled}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Select {label.toLowerCase()}
        <select className="input-field mt-1" value={value || ""} required={required} disabled={disabled || query.isLoading} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose…</option>
          {hasSelection && <option value={value}>Selected record ({shortId(value)})</option>}
          {rows.filter(includeOption).map((row) => <option key={row.id} value={row.id}>{textOf(row)}</option>)}
        </select>
      </label>
      {query.isLoading && <p role="status" className="text-sm text-slate-500">Loading {label.toLowerCase()}…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && rows.length === 0 && <p className="text-sm text-slate-500">No matching records.</p>}
      {query.data?.meta && <Pagination meta={query.data.meta} page={page} setPage={setPage} />}
    </div>
  );
}

function Field({ label, name, register, errors, ...props }) {
  return (
    <div>
      <label htmlFor={`teaching-${name}`} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <input id={`teaching-${name}`} className="input-field" {...register(name)} {...props} />
      {errors[name] && <p role="alert" className="mt-1 text-sm text-red-700">{errors[name].message}</p>}
    </div>
  );
}

function FormDialog({ title, onClose, children, busy = false }) {
  return <Dialog title={title} onClose={onClose} busy={busy}>{children}</Dialog>;
}

function TeacherForm({ record, onClose }) {
  const editing = Boolean(record);
  const mutation = useTeachingMutation(
    (body) => editing ? teachingApi.updateTeacher(record.id, body) : teachingApi.createTeacher(body),
    editing ? "Teacher profile updated." : "Teacher profile created.",
  );
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(teachingSchemas.teacher),
    defaultValues: {
      first_name: record?.first_name ?? "",
      last_name: record?.last_name ?? "",
      employee_number: record?.employee_number ?? "",
      email: record?.email ?? "",
      whatsapp_number: record?.whatsapp_number ?? "",
      user_account_id: record?.user_account_id ?? "",
    },
  });
  return (
    <FormDialog title={editing ? "Edit teacher profile" : "Add teacher profile"} onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">A teacher profile is separate from a login account. This form does not create or activate an account.</p>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((body) => {
        mutation.mutate(body, { onSuccess: onClose });
      })}>
        <Field name="first_name" label="First name" register={register} errors={errors} maxLength={100} required />
        <Field name="last_name" label="Last name" register={register} errors={errors} maxLength={100} required />
        <Field name="employee_number" label="Employee number (optional)" register={register} errors={errors} maxLength={50} />
        <Field name="email" label="Profile contact email (optional)" register={register} errors={errors} type="email" maxLength={254} />
        <Field name="whatsapp_number" label="WhatsApp number (optional)" type="tel" register={register} errors={errors} maxLength={32} />
        <p className="-mt-3 text-xs text-slate-600">Use 07XX XXX XXX, 01XX XXX XXX or an international number starting with +. Leave blank to choose a chat manually.</p>
        <Field name="user_account_id" label="Existing canonical teacher account UUID (optional)" register={register} errors={errors} maxLength={36} />
        <p className="-mt-3 text-xs text-slate-600">Link only an existing active account with the teacher role. Leave blank to invite a new teacher from the directory.</p>
        <ErrorMessage error={mutation.error} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save profile"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </FormDialog>
  );
}

function SubjectForm({ record, onClose }) {
  const editing = Boolean(record);
  const mutation = useTeachingMutation(
    (body) => editing ? teachingApi.updateSubject(record.id, body) : teachingApi.createSubject(body),
    editing ? "Subject updated." : "Subject created.",
  );
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(teachingSchemas.subject),
    defaultValues: { code: record?.code ?? "", name: record?.name ?? "" },
  });
  return (
    <FormDialog title={editing ? "Edit subject" : "Create subject"} onClose={onClose} busy={mutation.isPending}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((body) => {
        mutation.mutate(body, { onSuccess: onClose });
      })}>
        <Field name="code" label="Subject code" register={register} errors={errors} maxLength={50} required />
        <Field name="name" label="Subject name" register={register} errors={errors} maxLength={150} required />
        <ErrorMessage error={mutation.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save subject"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </FormDialog>
  );
}

function ConfirmAction({ title, message, onClose, mutation, actionLabel }) {
  return (
    <FormDialog title={title} onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-700">{message}</p>
      <ErrorMessage error={mutation.error} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-danger" disabled={mutation.isPending} onClick={async () => {
          await mutation.mutateAsync();
          onClose();
        }}>{mutation.isPending ? "Saving…" : actionLabel}</button>
        <button className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </FormDialog>
  );
}

function TeacherDetail({ teacher, onClose }) {
  const [page, setPage] = useState(1);
  const [offeringId, setOfferingId] = useState(null);
  const detail = useQuery({
    queryKey: ["teaching", "teacher", teacher.id],
    queryFn: () => teachingApi.teacher(teacher.id),
  });
  const assignments = useQuery({
    queryKey: ["teaching", "teacher-assignments", teacher.id, page],
    queryFn: () => teachingApi.teacherAssignments(teacher.id, { page, limit: PAGE_SIZE }),
  });
  const row = detail.data?.data ?? teacher;
  return (
    <FormDialog title="Teacher profile" onClose={onClose}>
      {detail.isLoading && <p role="status">Loading teacher details…</p>}
      <ErrorMessage error={detail.error} />
      {detail.isSuccess && <>
        <dl className="grid gap-3 sm:grid-cols-2">
          <DetailItem label="Name" value={nameOf(row)} />
          <DetailItem label="Employee number" value={row.employee_number || "Not recorded"} />
          <DetailItem label="WhatsApp" value={row.whatsapp_number || "Not recorded"} />
          <DetailItem label="Profile contact email" value={row.email || "Not recorded"} />
          <DetailItem label="Teacher profile" value={statusLabel(row.is_active)} />
          <DetailItem label="Login account" value={row.user_account_id ? `Linked · ${shortId(row.user_account_id)}` : "No linked login account"} />
          <DetailItem label="Login account status" value={row.user_account_id ? "Not exposed by this API" : "Not applicable"} />
        </dl>
        <section className="space-y-3">
          <h3 className="font-semibold text-slate-900">Class-subject assignment history</h3>
          <p className="text-sm text-slate-600">Assignment records are scoped to one offering (class, subject and academic year). This response provides IDs, not class or subject names.</p>
          {assignments.isLoading && <p role="status">Loading assignment history…</p>}
          <ErrorMessage error={assignments.error} />
          {assignments.isSuccess && <>
            <DataTable data={getRows(assignments.data)} emptyMessage="No assignment history for this teacher." columns={[
              { key: "class_subject_allocation_id", header: "Offering", render: (item) => shortId(item.class_subject_allocation_id) },
              { key: "class_id", header: "Class reference", render: (item) => shortId(item.class_id) },
              { key: "subject_id", header: "Subject reference", render: (item) => shortId(item.subject_id) },
              { key: "starts_on", header: "Starts" },
              { key: "ends_on", header: "Ends", render: (item) => item.ends_on || "Current" },
            ]} actions={(item) => <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setOfferingId(item.class_subject_allocation_id)}>View offering</button>} />
            <Pagination meta={assignments.data.meta} page={page} setPage={setPage} />
          </>}
        </section>
      </>}
      <button type="button" className="btn-secondary" onClick={onClose}>Close</button>
      {offeringId && <OfferingAssignments offering={{ id: offeringId }} onClose={() => setOfferingId(null)} />}
    </FormDialog>
  );
}

function DetailItem({ label, value }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-slate-900">{value}</dd></div>;
}

function TeacherDirectory() {
  const layout = useState(true);
  const [selected, setSelected] = useState([]);
  const [inviting, setInviting] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const query = useQuery({
    queryKey: ["teaching", "teachers", search, status, page],
    queryFn: () => teachingApi.teachers({ ...pageParams(page, search), ...(status ? { is_active: status } : {}) }),
  });
  const deactivate = useTeachingMutation(() => teachingApi.deactivateTeacher(deactivateTarget.id), "Teacher profile deactivated.");
  const reactivate = useTeachingMutation(({ id }) => teachingApi.updateTeacher(id, { is_active: true }), "Teacher profile activated.");
  const rows = getRows(query.data);
  return <section className="management-panel space-y-4" aria-labelledby="teacher-directory-heading">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="teacher-directory-heading" className="text-xl font-semibold text-[#0B1F38]">Teacher directory</h2><p className="mt-1 text-sm text-slate-600">Manage staff profiles independently from login accounts.</p></div>
      <button className="btn-primary" onClick={() => setForm({})}><Plus size={16} /> Add teacher</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-[minmax(14rem,1fr)_12rem]">
      <SearchBox label="Search teachers" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
      <label className="text-sm font-medium text-slate-700">Profile status
        <select className="input-field mt-1" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option>
        </select>
      </label>
    </div>
    {query.isLoading && <p role="status">Loading teacher directory…</p>}
    <ErrorMessage error={query.error} />
    {inviting && <TeacherInvitations teachers={inviting} onClose={() => { setInviting(null); setSelected([]); }} />}
    {selected.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-teal-50 p-3">
      <button className="btn-primary" onClick={() => setInviting(selected)}>Prepare WhatsApp links ({selected.length})</button>
      <button className="btn-secondary" onClick={() => setSelected([])}>Clear selection</button>
    </div>}
    {query.isSuccess && <>
      <ManagementDirectory layout={layout} meta={query.data.meta} icon={GraduationCap} primary="name"
        reset={(search || status) && (() => { setSearch(""); setStatus(""); setPage(1); })}
        data={rows} emptyMessage="No teacher profiles match these filters." columns={[
        { key: "invite", header: "Select", render: (row) => <input type="checkbox" aria-label={`Select ${nameOf(row)} for invitation`}
          checked={selected.some(t => t.id === row.id)}
          disabled={!row.is_active || (selected.length >= 25 && !selected.some(t => t.id === row.id))}
          onChange={event => setSelected(event.target.checked ? [...selected, row] : selected.filter(t => t.id !== row.id))} /> },
        { key: "name", header: "Teacher", render: (row) => <span className="font-medium">{nameOf(row)}</span> },
        { key: "employee_number", header: "Employee number", render: (row) => row.employee_number || "—" },
        { key: "email", header: "Profile email", render: (row) => row.email || "—" },
        { key: "account", header: "Login account", render: (row) => row.user_account_id ? `Linked · ${shortId(row.user_account_id)}` : "Not linked" },
        { key: "is_active", header: "Profile status", render: (row) => statusLabel(row.is_active) },
      ]} actions={(row) => <>
        {row.is_active && <button className="btn-secondary !px-2 !py-1" onClick={() => setInviting([row])}>{row.user_account_id ? "Share sign-in" : "Invite"}</button>}
        <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setDetail(row)}>View</button>
        <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setForm(row)}>Edit</button>
        {row.is_active
          ? <button type="button" className="btn-danger !px-2 !py-1" onClick={() => setDeactivateTarget(row)}>Deactivate</button>
          : <button type="button" className="btn-secondary !px-2 !py-1" disabled={reactivate.isPending} onClick={() => reactivate.mutate({ id: row.id })}>Activate</button>}
      </>} />
      <Pagination meta={query.data.meta} page={page} setPage={setPage} />
    </>}
    {form && <TeacherForm record={form.id ? form : null} onClose={() => setForm(null)} />}
    {detail && <TeacherDetail teacher={detail} onClose={() => setDetail(null)} />}
    {deactivateTarget && <ConfirmAction
      title="Deactivate teacher profile"
      message={`Deactivate ${nameOf(deactivateTarget)}? Existing assignment history will be retained. This does not deactivate a linked login account.`}
      mutation={deactivate}
      actionLabel="Confirm deactivation"
      onClose={() => setDeactivateTarget(null)}
    />}
  </section>;
}

function SubjectDirectory() {
  const layout = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [target, setTarget] = useState(null);
  const [detail, setDetail] = useState(null);
  const query = useQuery({
    queryKey: ["teaching", "subjects", search, status, page],
    queryFn: () => teachingApi.subjects({ ...pageParams(page, search), ...(status ? { is_active: status } : {}) }),
  });
  const deactivate = useTeachingMutation(() => teachingApi.deactivateSubject(target.id), "Subject deactivated.");
  const activate = useTeachingMutation(({ id }) => teachingApi.updateSubject(id, { is_active: true }), "Subject activated.");
  return <section className="management-panel space-y-4" aria-labelledby="subject-directory-heading">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="subject-directory-heading" className="text-xl font-semibold text-[#0B1F38]">Subject catalogue</h2><p className="mt-1 text-sm text-slate-600">Manage school subjects and their codes. Codes are saved in uppercase.</p></div>
      <button className="btn-primary" onClick={() => setForm({})}><Plus size={16} /> Add subject</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-[minmax(14rem,1fr)_12rem]">
      <SearchBox label="Search subjects" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
      <label className="text-sm font-medium text-slate-700">Subject status
        <select className="input-field mt-1" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option>
        </select>
      </label>
    </div>
    {query.isLoading && <p role="status">Loading subjects…</p>}
    <ErrorMessage error={query.error} />
    {query.isSuccess && <>
      <ManagementDirectory layout={layout} meta={query.data.meta} icon={BookOpen} primary="name"
        reset={(search || status) && (() => { setSearch(""); setStatus(""); setPage(1); })}
        data={getRows(query.data)} emptyMessage="No subjects match these filters." columns={[
        { key: "code", header: "Code", render: (row) => <span className="font-mono font-semibold">{row.code}</span> },
        { key: "name", header: "Subject" },
        { key: "is_active", header: "Status", render: (row) => statusLabel(row.is_active) },
      ]} actions={(row) => <>
        <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setDetail(row)}>View</button>
        <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setForm(row)}>Edit</button>
        {row.is_active
          ? <button type="button" className="btn-danger !px-2 !py-1" onClick={() => setTarget(row)}>Deactivate</button>
          : <button type="button" className="btn-secondary !px-2 !py-1" disabled={activate.isPending} onClick={() => activate.mutate({ id: row.id })}>Activate</button>}
      </>} />
      <Pagination meta={query.data.meta} page={page} setPage={setPage} />
    </>}
    {form && <SubjectForm record={form.id ? form : null} onClose={() => setForm(null)} />}
    {detail && <SubjectDetail subject={detail} onClose={() => setDetail(null)} />}
    {target && <ConfirmAction title="Deactivate subject" message={`Deactivate ${target.code} · ${target.name}? Historical offerings are retained.`} mutation={deactivate} actionLabel="Confirm deactivation" onClose={() => setTarget(null)} />}
  </section>;
}

function AcademicSelectors({ yearId, classId, subjectId, onYear, onClass, onSubject }) {
  return <div className="grid gap-3 md:grid-cols-3">
    <PagedSelect
      label="Academic year"
      value={yearId}
      onChange={(id) => { onYear(id); onClass(""); }}
      queryKey="years"
      load={(params) => academicApi.years(params)}
      textOf={(row) => `${row.code} · ${row.name} · ${row.status}`}
    />
    <PagedSelect
      label="Class"
      value={classId}
      onChange={onClass}
      disabled={!yearId}
      queryKey={["classes", yearId]}
      load={(params) => academicApi.classes({ ...params, academic_year_id: yearId, is_active: "true" })}
      textOf={(row) => `${row.name} · ${row.grade_name || row.grade_code || "Grade"} · ${row.academic_year_code}`}
    />
    <PagedSelect
      label="Subject"
      value={subjectId}
      onChange={onSubject}
      queryKey="subjects"
      load={(params) => teachingApi.subjects({ ...params, is_active: "true" })}
      textOf={(row) => `${row.code} · ${row.name}`}
    />
  </div>;
}

function OfferingForm({ onClose }) {
  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const mutation = useTeachingMutation((body) => teachingApi.createOffering(body), "Class-subject offering created.");
  const { control, handleSubmit, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(teachingSchemas.offering),
    defaultValues: { academic_year_id: "", class_id: "", subject_id: "" },
  });
  return <FormDialog title="Create class-subject offering" onClose={onClose} busy={mutation.isPending}>
    <p className="text-sm text-slate-600">An offering ties one subject to one class in one academic year. Choose the academic year before selecting its class.</p>
    <form className="space-y-4" onSubmit={handleSubmit((body) => {
      mutation.mutate(body, { onSuccess: onClose });
    })}>
      <Controller name="academic_year_id" control={control} render={() =>
        <PagedSelect label="Academic year" value={yearId} onChange={(id) => {
          setYearId(id); setClassId(""); setValue("academic_year_id", id); setValue("class_id", "");
        }} queryKey="offering-years" load={(params) => academicApi.years(params)}
        textOf={(row) => `${row.code} · ${row.name} · ${row.status}`} includeOption={(row) => row.status !== "CLOSED"} required />} />
      {errors.academic_year_id && <p role="alert" className="text-sm text-red-700">{errors.academic_year_id.message}</p>}
      <Controller name="class_id" control={control} render={() =>
        <PagedSelect label="Class" value={classId} onChange={(id) => {
          setClassId(id); setValue("class_id", id);
        }} disabled={!yearId} queryKey={["offering-classes", yearId]}
        load={(params) => academicApi.classes({ ...params, academic_year_id: yearId, is_active: "true" })}
        textOf={(row) => `${row.name} · ${row.grade_name || row.grade_code || "Grade"}`} required />} />
      {errors.class_id && <p role="alert" className="text-sm text-red-700">{errors.class_id.message}</p>}
      <Controller name="subject_id" control={control} render={({ field }) =>
        <PagedSelect label="Subject" value={subjectId} onChange={(id) => {
          setSubjectId(id); field.onChange(id);
        }} queryKey="offering-subjects" load={(params) => teachingApi.subjects({ ...params, is_active: "true" })}
        textOf={(row) => `${row.code} · ${row.name}`} required />} />
      {errors.subject_id && <p role="alert" className="text-sm text-red-700">{errors.subject_id.message}</p>}
      <ErrorMessage error={mutation.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={mutation.isPending || !yearId || !classId || !subjectId}>{mutation.isPending ? "Creating…" : "Create offering"}</button>
        <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </form>
  </FormDialog>;
}

function AssignmentForm({ offering, onClose }) {
  const mutation = useTeachingMutation(
    ({ body }) => teachingApi.createAssignment(offering.id, body),
    "Teacher assigned to this class-subject offering.",
  );
  const { control, register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(teachingSchemas.assignment),
    defaultValues: { teacher_id: "", starts_on: "", reason: "" },
  });
  return <FormDialog title="Assign teacher" onClose={onClose} busy={mutation.isPending}>
    <p className="text-sm text-slate-700"><strong>{offering.class_name}</strong> · {offering.subject_code} {offering.subject_name} · {offering.academic_year_code}</p>
    <p className="text-sm text-slate-600">This assignment applies only to this class-subject offering. The backend rejects overlapping periods for the same teacher and offering.</p>
    <form className="space-y-4" noValidate onSubmit={handleSubmit(({ teacher_id, starts_on, reason }) => {
      mutation.mutate({ body: { teacher_id, starts_on, reason } }, { onSuccess: onClose });
    })}>
      <Controller name="teacher_id" control={control} render={({ field }) =>
        <PagedSelect label="Teacher profile" value={field.value} onChange={field.onChange}
          queryKey="assignment-teachers"
          load={(params) => teachingApi.teachers({ ...params, is_active: "true" })}
          textOf={nameOf} required />} />
      {errors.teacher_id && <p role="alert" className="text-sm text-red-700">{errors.teacher_id.message}</p>}
      <Field name="starts_on" label="Effective start date" type="date" register={register} errors={errors} required />
      <Field name="reason" label="Reason" register={register} errors={errors} maxLength={500} required />
      <ErrorMessage error={mutation.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Assigning…" : "Confirm assignment"}</button>
        <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </form>
  </FormDialog>;
}

function AssignmentActionForm({ offering, assignment, action, onClose }) {
  const replacing = action === "replace";
  const mutation = useTeachingMutation(
    ({ body }) => replacing
      ? teachingApi.replaceAssignment(offering.id, assignment.id, body)
      : teachingApi.endAssignment(offering.id, assignment.id, body),
    replacing ? "Teacher assignment replaced." : "Teacher assignment ended.",
  );
  const { control, register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(replacing ? teachingSchemas.replaceAssignment : teachingSchemas.endAssignment),
    defaultValues: replacing ? { teacher_id: "", effective_on: "", reason: "" } : { ends_on: "", reason: "" },
  });
  return <FormDialog title={replacing ? "Replace teacher assignment" : "End teacher assignment"} onClose={onClose} busy={mutation.isPending}>
    <p className="text-sm text-slate-700">{assignment.teacher_name} · {offering.class_name} · {offering.subject_code} {offering.subject_name}</p>
    <p className="text-sm text-slate-600">{replacing
      ? "The backend performs replacement atomically and ends the current assignment the day before the successor takes effect."
      : "This ends the assignment history record; it does not delete the record or change other offerings."}</p>
    <form className="space-y-4" noValidate onSubmit={handleSubmit((body) => {
      mutation.mutate({ body }, { onSuccess: onClose });
    })}>
      {replacing
        ? <>
          <Controller name="teacher_id" control={control} render={({ field }) =>
            <PagedSelect label="Replacement teacher profile" value={field.value} onChange={field.onChange}
              queryKey="replacement-teachers"
              load={(params) => teachingApi.teachers({ ...params, is_active: "true" })}
              textOf={nameOf} required />} />
          {errors.teacher_id && <p role="alert" className="text-sm text-red-700">{errors.teacher_id.message}</p>}
          <Field name="effective_on" label="Replacement effective date" type="date" register={register} errors={errors} required />
        </>
        : <Field name="ends_on" label="Assignment end date" type="date" register={register} errors={errors} required />}
      <Field name="reason" label="Reason" register={register} errors={errors} maxLength={500} required />
      <ErrorMessage error={mutation.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : replacing ? "Confirm replacement" : "Confirm end"}</button>
        <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </form>
  </FormDialog>;
}

function Offerings() {
  const layout = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState(null);
  const query = useQuery({
    queryKey: ["teaching", "offerings", page, search, yearId, classId, subjectId],
    queryFn: () => teachingApi.offerings({
      ...pageParams(page, search),
      ...(yearId ? { academic_year_id: yearId } : {}),
      ...(classId ? { class_id: classId } : {}),
      ...(subjectId ? { subject_id: subjectId } : {}),
    }),
  });
  const changeStatus = useTeachingMutation(
    ({ offering, active }) => teachingApi.updateOffering(offering.id, { is_active: active }),
    "Offering status updated.",
  );
  const deactivate = useTeachingMutation(() => teachingApi.deactivateOffering(action.id), "Offering deactivated.");
  const rows = getRows(query.data);
  return <section className="management-panel space-y-4" aria-labelledby="offerings-heading">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="offerings-heading" className="text-xl font-semibold text-[#0B1F38]">Class-subject offerings</h2><p className="mt-1 text-sm text-slate-600">Connect classes to subjects for each academic year and manage teacher assignments.</p></div>
      <button className="btn-primary" onClick={() => setFormOpen(true)}><Plus size={16} /> Create offering</button>
    </div>
    <AcademicSelectors
      yearId={yearId} classId={classId} subjectId={subjectId}
      onYear={(value) => { setYearId(value); setClassId(""); setPage(1); }}
      onClass={(value) => { setClassId(value); setPage(1); }}
      onSubject={(value) => { setSubjectId(value); setPage(1); }}
    />
    <SearchBox label="Search offerings" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
    {query.isLoading && <p role="status">Loading offerings…</p>}
    <ErrorMessage error={query.error} />
    {query.isSuccess && <>
      <ManagementDirectory layout={layout} meta={query.data.meta} icon={Link2} primary="class_name"
        reset={(search || yearId || classId || subjectId) && (() => { setSearch(""); setYearId(""); setClassId(""); setSubjectId(""); setPage(1); })}
        data={rows} emptyMessage="No offerings match these filters." columns={[
        { key: "class_name", header: "Class" },
        { key: "academic_year_code", header: "Academic year" },
        { key: "subject", header: "Subject", render: (row) => `${row.subject_code} · ${row.subject_name}` },
        { key: "is_active", header: "Offering status", render: (row) => statusLabel(row.is_active) },
        { key: "subject_is_active", header: "Subject status", render: (row) => statusLabel(row.subject_is_active) },
      ]} actions={(row) => <>
        <button type="button" className="btn-secondary !px-2 !py-1" onClick={() => setSelected(row)}>Assignments</button>
        {row.is_active
          ? <button type="button" className="btn-danger !px-2 !py-1" onClick={() => setAction(row)}>Deactivate</button>
          : <button type="button" className="btn-secondary !px-2 !py-1" disabled={changeStatus.isPending} onClick={() => changeStatus.mutate({ offering: row, active: true })}>Activate</button>}
      </>} />
      <Pagination meta={query.data.meta} page={page} setPage={setPage} />
    </>}
    {formOpen && <OfferingForm onClose={() => setFormOpen(false)} />}
    {action && <ConfirmAction title="Deactivate offering" message="Deactivate this offering? Existing assignment and examination history remain attached." mutation={deactivate} actionLabel="Confirm deactivation" onClose={() => setAction(null)} />}
    {selected && <OfferingAssignments offering={selected} onClose={() => setSelected(null)} />}
  </section>;
}

function OfferingAssignments({ offering, onClose }) {
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [action, setAction] = useState(null);
  const [teacherId, setTeacherId] = useState("");
  const detail = useQuery({
    queryKey: ["teaching", "offering", offering.id],
    queryFn: () => teachingApi.offering(offering.id),
  });
  const query = useQuery({
    queryKey: ["teaching", "offering-assignments", offering.id, page],
    queryFn: () => teachingApi.offeringAssignments(offering.id, { page, limit: PAGE_SIZE }),
    enabled: detail.isSuccess,
  });
  const teacherHistory = useQuery({
    queryKey: ["teaching", "teacher-assignments", teacherId, page],
    queryFn: () => teachingApi.teacherAssignments(teacherId, { page, limit: PAGE_SIZE }),
    enabled: Boolean(teacherId),
  });
  const record = detail.data?.data ?? offering;
  const source = teacherId ? teacherHistory : query;
  const visible = teacherId
    ? getRows(teacherHistory.data).filter((row) => row.class_subject_allocation_id === offering.id)
    : getRows(query.data);
  return <FormDialog title="Offering assignment history" onClose={onClose}>
    {detail.isLoading && <p role="status">Loading offering details…</p>}
    <ErrorMessage error={detail.error} />
    <div className="space-y-1 text-sm text-slate-700">
      <p className="font-semibold">{record.class_name} · {record.subject_code} {record.subject_name}</p>
      <p>Academic year {record.academic_year_code} · Offering {shortId(record.id)}</p>
      <p>Each teacher assignment applies to this exact offering only.</p>
    </div>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-52 flex-1">
        <PagedSelect label="Filter by teacher" value={teacherId} onChange={(id) => { setTeacherId(id); setPage(1); }}
          queryKey="assignment-filter-teachers"
          load={(params) => teachingApi.teachers({ ...params, is_active: "true" })}
          textOf={nameOf} />
      </div>
      <button className="btn-primary" disabled={!record.is_active || !record.subject_is_active} onClick={() => setForm(true)}>Assign teacher</button>
    </div>
    {!record.is_active && <p className="text-sm text-amber-800">This offering is inactive; new assignments are unavailable.</p>}
    {source.isLoading && <p role="status">Loading assignment history…</p>}
    <ErrorMessage error={source.error} />
    {source.isSuccess && <>
      <DataTable data={visible} emptyMessage={teacherId ? "No assignment for this teacher on this offering in the current history page." : "No assignments for this offering yet."} columns={[
        { key: "teacher_name", header: "Teacher" },
        { key: "employee_number", header: "Employee number", render: (row) => row.employee_number || "—" },
        { key: "starts_on", header: "Starts" },
        { key: "ends_on", header: "Ends", render: (row) => row.ends_on || "Current" },
        { key: "assignment_reason", header: "Reason", render: (row) => row.assignment_reason || "—" },
      ]} actions={(row) => row.ends_on === null && <>
        <button className="btn-secondary !px-2 !py-1" onClick={() => setAction({ assignment: row, verb: "replace" })}>Replace</button>
        <button className="btn-danger !px-2 !py-1" onClick={() => setAction({ assignment: row, verb: "end" })}>End</button>
      </>} />
      <Pagination meta={source.data.meta} page={page} setPage={setPage} />
    </>}
    {form && <AssignmentForm offering={record} onClose={() => setForm(false)} />}
    {action && <AssignmentActionForm offering={record} assignment={action.assignment} action={action.verb} onClose={() => setAction(null)} />}
  </FormDialog>;
}

const sections = [
  { id: "teachers", label: "Teachers", icon: GraduationCap, view: TeacherDirectory },
  { id: "subjects", label: "Subjects", icon: BookOpen, view: SubjectDirectory },
  { id: "offerings", label: "Offerings & assignments", icon: Link2, view: Offerings },
];

export default function TeachingManagement({ initialSection = "teachers" }) {
  const [active, setActive] = useState(initialSection);
  const current = sections.find((section) => section.id === active) ?? sections[0];
  const View = current.view;
  return <div className="management-home mx-auto max-w-7xl space-y-5">
    <header>
      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-teal-700">School administration</p>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">Teaching &amp; staff management</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-600">Manage teacher profiles, the subject catalogue, year-specific class-subject offerings and their assignment history.</p>
    </header>
    <nav aria-label="Teaching management sections" className="management-nav">
      {sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={active === id ? "page" : undefined} onClick={() => setActive(id)}>
        <Icon size={16} aria-hidden="true" />{label}
      </button>)}
    </nav>
    <View />
  </div>;
}
