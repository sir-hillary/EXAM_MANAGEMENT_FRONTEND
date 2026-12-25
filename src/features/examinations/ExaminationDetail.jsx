import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueries } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Plus, Users } from "lucide-react";
import DataTable from "../../components/ui/DataTable.jsx";
import { Dialog, ErrorMessage, Pagination } from "../academic/AcademicCommon.jsx";
import { academicApi } from "../../api/academic.api.js";
import { teachingApi } from "../../api/teaching.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import { ConfirmAction, ExaminationForm, SearchablePicker, StatusBadge } from "./ExaminationControls.jsx";
import { PAGE_SIZE, examinationPageParams, rowsOf, shortId, useExaminationMutation } from "./examinationUtils.js";
import { examinationSchemas } from "./examinationSchemas.js";

const labelOfClass = (row) => `${row.name} · ${row.grade_name || row.grade_code || "Grade"} · ${row.academic_year_code || ""}`;
const dateToday = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function DetailItem({ label, children }) {
  return <div className="min-w-0"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-slate-900">{children ?? "—"}</dd></div>;
}

function ExaminationOverview({ examination, term, year }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-slate-900">Examination overview</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DetailItem label="Status"><StatusBadge status={examination.status} /></DetailItem>
        <DetailItem label="Academic year">{year?.name || shortId(examination.academic_year_id)}</DetailItem>
        <DetailItem label="Term">{term?.name || shortId(examination.term_id)}</DetailItem>
        <DetailItem label="Start date">{examination.starts_on || "Not scheduled"}</DetailItem>
        <DetailItem label="End date">{examination.ends_on || "Not scheduled"}</DetailItem>
        <DetailItem label="Created">{examination.created_at ? new Date(examination.created_at).toLocaleString() : "—"}</DetailItem>
      </dl>
      <p className="mt-5 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
        The backend lifecycle is DRAFT → ACTIVE → CLOSED. Closed examinations cannot be reopened. Roster membership corrections are limited to draft examinations.
      </p>
    </section>
  );
}

function AddClassDialog({ examination, participantDetails, participantsLoading, participantsError, onClose }) {
  const [selectedId, setSelectedId] = useState("");
  const selectedClass = useQuery({
    queryKey: ["academic", "class", selectedId],
    queryFn: () => academicApi.class(selectedId),
    enabled: Boolean(selectedId),
  });
  const mutation = useExaminationMutation("Class added to the examination.");
  const loadedDetails = participantDetails.filter((item) => item.status === "success").map((item) => item.data?.data).filter(Boolean);
  const divisionIds = new Set(loadedDetails.map((item) => item.division_id));
  const mixedDivisions = divisionIds.size > 1;
  const commonDivisionId = divisionIds.size === 1 ? [...divisionIds][0] : null;
  const commonDivisionCode = loadedDetails[0]?.division_code ?? null;
  const detailsStillLoading = participantsLoading || participantDetails.some((item) => item.isLoading);
  const detailsFailed = Boolean(participantsError) || participantDetails.some((item) => item.isError);
  const selectionValid = selectedClass.data?.data && (!commonDivisionId || selectedClass.data.data.division_id === commonDivisionId);
  return (
    <Dialog title="Add participating class" onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">Classes must be active and belong to this examination year. This workflow also keeps participation within the same division.</p>
      {commonDivisionCode && <p className="text-sm font-medium text-slate-700">Existing division: {commonDivisionCode}</p>}
      {mixedDivisions && <p role="alert" className="text-sm text-red-700">Existing participation spans multiple divisions. Resolve the configuration before adding another class.</p>}
      {participantsError && <ErrorMessage error={participantsError} />}
      {participantDetails.filter((item) => item.isError).map((item) => <ErrorMessage key={item.dataUpdatedAt} error={item.error} />)}
      <SearchablePicker label="Active class" value={selectedId} queryKey={["classes", examination.academic_year_id]}
        load={(params) => academicApi.classes({ ...params, academic_year_id: examination.academic_year_id, is_active: "true" })}
        textOf={labelOfClass}
        includeOption={(item) => !commonDivisionCode || item.division_code === commonDivisionCode}
        onChange={(value) => setSelectedId(value)} />
      {detailsStillLoading && <p role="status">Loading participating class divisions…</p>}
      <ErrorMessage error={selectedClass.error} />
      {selectedId && selectionValid && <p className="text-sm text-emerald-800">Eligible class selected: {selectedClass.data.data.division_code} division.</p>}
      {selectedId && selectedClass.isSuccess && !selectionValid && <p role="alert" className="text-sm text-red-700">The selected class is outside the examination division.</p>}
      <ErrorMessage error={mutation.error} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!selectedId || !selectionValid || mixedDivisions || detailsStillLoading || detailsFailed || mutation.isPending}
          onClick={() => mutation.mutate(() => examinationsApi.addClass(examination.id, selectedId), { onSuccess: onClose })}>
          {mutation.isPending ? "Adding…" : "Add class"}
        </button>
        <button className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
      <p className="text-xs text-slate-600">The backend does not expose a remove operation for a configured examination subject or paper; those records are shown without destructive controls.</p>
    </Dialog>
  );
}

function AddSubjectDialog({ examination, classId, onClose }) {
  const [allocationId, setAllocationId] = useState("");
  const mutation = useExaminationMutation("Subject configured for this class.");
  const loadOfferings = (params) => teachingApi.offerings({
    ...params, academic_year_id: examination.academic_year_id, class_id: classId,
    is_active: "true",
  });
  return (
    <Dialog title="Configure class subject" onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">Choose an active subject offering for this exact class and examination year. Only configured subjects are part of this examination.</p>
      <SearchablePicker label="Active subject offering" value={allocationId} queryKey={["offerings", examination.academic_year_id, classId]}
        load={loadOfferings}
        textOf={(item) => `${item.subject_code} · ${item.subject_name} · ${item.class_name}`}
        onChange={(value) => setAllocationId(value)} />
      <ErrorMessage error={mutation.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={!allocationId || mutation.isPending}
          onClick={() => mutation.mutate(() => examinationsApi.addSubject(examination.id, classId, allocationId), { onSuccess: onClose })}>
          {mutation.isPending ? "Saving…" : "Add subject"}
        </button>
        <button className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  );
}

function PaperForm({ examination, classId, subject, record, onClose }) {
  const mutation = useExaminationMutation(record ? "Paper updated." : "Paper created.");
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(examinationSchemas.paper),
    defaultValues: {
      paper_code: record?.paper_code ?? "",
      title: record?.title ?? "",
      maximum_marks: record?.maximum_marks ?? "",
      display_order: record?.display_order ?? "",
    },
  });
  const submit = (body) => mutation.mutate(
    () => record
      ? examinationsApi.updatePaper(examination.id, classId, subject.id, record.id, body)
      : examinationsApi.createPaper(examination.id, classId, subject.id, body),
    { onSuccess: onClose },
  );
  return (
    <Dialog title={record ? "Edit paper" : "Add paper"} onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">Papers belong to {subject.subject_code} · {subject.subject_name}. Marks are recorded against each paper, not questions.</p>
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        {[
          ["paper_code", "Paper code", "text", { maxLength: 50, required: true }],
          ["title", "Paper name", "text", { maxLength: 200, required: true }],
          ["maximum_marks", "Maximum marks", "number", { min: "0.01", step: "any", required: true }],
          ["display_order", "Display order (optional)", "number", { min: 1, step: 1 }],
        ].map(([name, label, type, props]) => <div key={name}>
          <label htmlFor={`paper-${name}`} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
          <input id={`paper-${name}`} className="input-field" type={type} {...register(name)} {...props} />
          {errors[name] && <p role="alert" className="mt-1 text-sm text-red-700">{errors[name].message}</p>}
        </div>)}
        <ErrorMessage error={mutation.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save paper"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}

function PaperManagement({ examination, classId, subject, canConfigure }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(undefined);
  const query = useQuery({
    queryKey: ["examinations", "papers", examination.id, classId, subject.id, pageNumber, search],
    queryFn: () => examinationsApi.papers(examination.id, classId, subject.id, examinationPageParams(pageNumber, search)),
  });
  const columns = [
    { key: "paper_code", header: "Code" },
    { key: "title", header: "Paper" },
    { key: "maximum_marks", header: "Maximum marks" },
    { key: "display_order", header: "Order" },
  ];
  return (
    <section className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h4 className="font-semibold text-slate-900">Papers</h4><p className="text-xs text-slate-600">Each paper has its own maximum marks.</p></div>
        {canConfigure && <button className="btn-primary inline-flex items-center gap-1" onClick={() => setEditing(null)}><Plus size={15} aria-hidden="true" /> Add paper</button>}
      </div>
      <label className="block text-sm font-medium text-slate-700">Search papers
        <input className="input-field mt-1" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} />
      </label>
      {query.isLoading && <p role="status">Loading papers…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && <>
        <DataTable data={rowsOf(query.data)} columns={columns} emptyMessage="No papers configured for this subject."
          actions={canConfigure ? (row) => <button className="btn-secondary" onClick={() => setEditing(row)}>Edit</button> : undefined} />
        <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />
      </>}
      {editing !== undefined && <PaperForm examination={examination} classId={classId} subject={subject}
        record={editing || null} onClose={() => setEditing(undefined)} />}
    </section>
  );
}

async function loadAllPages(loader) {
  const first = await loader({ page: 1, limit: 100 });
  const result = [...rowsOf(first)];
  for (let pageNumber = 2; pageNumber <= (first.meta?.total_pages ?? 1); pageNumber += 1) {
    result.push(...rowsOf(await loader({ page: pageNumber, limit: 100 })));
  }
  return result;
}

async function loadWeightPeriods(examination, classId, allocationId) {
  const exams = await loadAllPages((params) => examinationsApi.list({
    ...params, academic_year_id: examination.academic_year_id, term_id: examination.term_id,
  }));
  const periods = await Promise.all(exams.map(async (exam) => {
    const classes = await loadAllPages((params) => examinationsApi.classes(exam.id, params));
    if (!classes.some((item) => item.class_id === classId)) return [];
    const subjects = await loadAllPages((params) => examinationsApi.subjects(exam.id, classId, params));
    return subjects
      .filter((item) => item.class_subject_allocation_id === allocationId)
      .map((item) => ({ ...item, period_title: exam.title, period_starts_on: exam.starts_on, period_ends_on: exam.ends_on, period_status: exam.status }));
  }));
  return periods.flat();
}

function WeightSchemeEditor({ examination, classId, subject, onClose }) {
  const [selected, setSelected] = useState({});
  const [weights, setWeights] = useState({});
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [formError, setFormError] = useState("");
  const mutation = useExaminationMutation("Assessment weight scheme finalized.");
  const offeringQuery = useQuery({
    queryKey: ["teaching", "offering", subject.class_subject_allocation_id],
    queryFn: () => teachingApi.offering(subject.class_subject_allocation_id),
  });
  const periodsQuery = useQuery({
    queryKey: ["examinations", "weight-periods", examination.term_id, classId, subject.class_subject_allocation_id],
    queryFn: () => loadWeightPeriods(examination, classId, subject.class_subject_allocation_id),
    enabled: offeringQuery.isSuccess && offeringQuery.data?.data?.is_active === true,
  });
  const total = Object.entries(selected).reduce((sum, [id, checked]) => checked ? sum + (Number(weights[id]) || 0) : sum, 0);
  const tomorrow = new Date(`${dateToday()}T00:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const earliest = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  const submit = (event) => {
    event.preventDefault();
    setFormError("");
    const allocations = Object.entries(selected)
      .filter(([, checked]) => checked)
      .map(([examination_subject_id]) => ({
        examination_subject_id,
        weight_percentage: weights[examination_subject_id],
      }));
    const parsed = examinationSchemas.weightScheme.safeParse({
      term_id: examination.term_id,
      class_subject_allocation_id: subject.class_subject_allocation_id,
      effective_from: effectiveFrom,
      allocations,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || "Check the assessment weight configuration.");
      return;
    }
    if (effectiveFrom <= dateToday()) {
      setFormError("Effective date must be a future date; finalized schemes cannot be changed.");
      return;
    }
    mutation.mutate(() => examinationsApi.createWeightScheme(examination.id, parsed.data), { onSuccess: onClose });
  };
  return (
    <Dialog title="Create assessment weight version" onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">Configure weights for {subject.subject_code} · {subject.subject_name}. Select assessment periods explicitly; no default weights are applied or redistributed.</p>
      {offeringQuery.isLoading && <p role="status">Verifying the class-subject offering…</p>}
      <ErrorMessage error={offeringQuery.error} />
      {offeringQuery.isSuccess && offeringQuery.data?.data?.is_active !== true && <p role="alert" className="text-sm text-red-700">This offering is inactive. The backend will not accept a weight scheme for it.</p>}
      {periodsQuery.isLoading && <p role="status">Loading same-term assessment periods…</p>}
      <ErrorMessage error={periodsQuery.error} />
      {periodsQuery.isSuccess && periodsQuery.data.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No configured examination subjects were found for this offering in the term. Configure a subject first.</p>}
      {periodsQuery.isSuccess && periodsQuery.data.length > 0 && <form className="space-y-4" onSubmit={submit} noValidate>
        <fieldset className="space-y-3">
          <legend className="font-semibold text-slate-900">Assessment periods</legend>
          {periodsQuery.data.map((period) => <div key={period.id} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <label className="flex min-w-0 items-start gap-2 text-sm">
              <input type="checkbox" checked={Boolean(selected[period.id])} onChange={(event) => setSelected((value) => ({ ...value, [period.id]: event.target.checked }))} />
              <span className="min-w-0"><span className="block font-medium">{period.period_title}</span>
                <span className="block text-xs text-slate-600">{period.period_starts_on || "Unscheduled"} – {period.period_ends_on || "Unscheduled"} · {period.period_status}</span></span>
            </label>
            <label className="text-sm">Weight %
              <input className="input-field mt-1" type="number" min="0.0001" max="100" step="0.0001"
                disabled={!selected[period.id]} value={weights[period.id] ?? ""}
                onChange={(event) => setWeights((value) => ({ ...value, [period.id]: event.target.value }))} />
            </label>
          </div>)}
        </fieldset>
        <p aria-live="polite" className={Math.abs(total - 100) <= 0.00005 ? "font-semibold text-emerald-800" : "font-semibold text-amber-800"}>
          Selected total: {Number(total.toFixed(4))}% (required: 100%)
        </p>
        <label className="block text-sm font-medium text-slate-700">Effective from
          <input className="input-field mt-1" type="date" min={earliest} required value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} />
        </label>
        <p className="text-xs text-slate-600">The backend finalizes each scheme immediately and requires finalization before its future effective date. Finalized schemes are immutable; later changes require a new version.</p>
        {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        <ErrorMessage error={mutation.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={mutation.isPending || offeringQuery.data?.data?.is_active !== true}>{mutation.isPending ? "Saving…" : "Finalize new version"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>}
    </Dialog>
  );
}

function RosterCorrectionDialog({ examination, classId, roster, onClose }) {
  const [formError, setFormError] = useState("");
  const mutation = useExaminationMutation("Roster correction saved.");
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(examinationSchemas.rosterCorrection),
    defaultValues: {
      learner_id: roster.learner_id,
      placement_id: roster.placement_id,
      reason: "",
    },
  });
  const learnerId = useWatch({ control, name: "learner_id" });
  const placementId = useWatch({ control, name: "placement_id" });
  const placementsQuery = useQuery({
    queryKey: ["academic", "placements", learnerId, "roster-correction"],
    queryFn: () => academicApi.placements(learnerId, { page: 1, limit: 100 }),
    enabled: Boolean(learnerId),
  });
  const placements = rowsOf(placementsQuery.data).filter((item) =>
    item.class_id === classId && item.academic_year_id === examination.academic_year_id,
  );
  const submit = (body) => {
    setFormError("");
    const correction = {
      ...(body.learner_id !== roster.learner_id ? { learner_id: body.learner_id } : {}),
      ...(body.placement_id !== roster.placement_id ? { placement_id: body.placement_id } : {}),
      reason: body.reason,
    };
    if (!correction.learner_id && !correction.placement_id) {
      setFormError("Select a different learner or historical placement.");
      return;
    }
    const parsed = examinationSchemas.rosterCorrection.safeParse(correction);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || "Check the correction details.");
      return;
    }
    mutation.mutate(
      () => examinationsApi.correctRoster(examination.id, classId, roster.id, parsed.data),
      { onSuccess: onClose },
    );
  };
  return (
    <Dialog title={`Correct roster entry · ${roster.admission_number}`} onClose={onClose} busy={mutation.isPending}>
      <p className="text-sm text-slate-600">Corrections are audited and only allowed while the examination is a draft. The backend validates the learner's historical placement against the examination period.</p>
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        <input type="hidden" {...register("learner_id")} />
        <input type="hidden" {...register("placement_id")} />
        <SearchablePicker label="Learner" value={learnerId} queryKey={["learners", examination.id, classId]}
          load={(params) => academicApi.learners(params)}
          textOf={(item) => `${item.admission_number} · ${item.first_name} ${item.last_name}`}
          onChange={(value) => {
            if (value !== learnerId) setValue("placement_id", "");
            setValue("learner_id", value, { shouldValidate: true });
          }} />
        <label className="block text-sm font-medium text-slate-700">Historical placement for this class and academic year
          <select className="input-field mt-1" value={placementId || ""} disabled={placementsQuery.isLoading}
            onChange={(event) => setValue("placement_id", event.target.value, { shouldValidate: true })}>
            <option value="">Select a placement…</option>
            {placementId && !placements.some((item) => item.id === placementId) && <option value={placementId}>{shortId(placementId)} · existing placement</option>}
            {placements.map((item) => <option key={item.id} value={item.id}>
              {item.starts_on} – {item.ends_on || "Current"} · {item.placement_reason || "Placement"}
            </option>)}
          </select>
        </label>
        {placementsQuery.isLoading && <p role="status">Loading placement history…</p>}
        <ErrorMessage error={placementsQuery.error} />
        {placementsQuery.isSuccess && placements.length === 0 && <p className="text-sm text-amber-800">No placements for this learner match the selected class and academic year.</p>}
        <div>
          <label htmlFor="roster-correction-reason" className="mb-1 block text-sm font-medium text-slate-700">Audit reason</label>
          <textarea id="roster-correction-reason" className="input-field min-h-24" maxLength={500} {...register("reason")} />
          {errors.reason && <p role="alert" className="text-sm text-red-700">{errors.reason.message}</p>}
        </div>
        {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        <ErrorMessage error={mutation.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={mutation.isPending || placementsQuery.isLoading}>{mutation.isPending ? "Saving…" : "Save audited correction"}</button>
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}

function RosterManagement({ examination, classId }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [search, setSearch] = useState("");
  const [correction, setCorrection] = useState(null);
  const [confirmInitialize, setConfirmInitialize] = useState(false);
  const query = useQuery({
    queryKey: ["examinations", "rosters", examination.id, classId, pageNumber, search],
    queryFn: () => examinationsApi.rosters(examination.id, classId, examinationPageParams(pageNumber, search)),
  });
  const rows = rowsOf(query.data);
  const columns = [
    { key: "admission_number", header: "Admission number" },
    { key: "learner", header: "Learner", render: (row) => `${row.first_name} ${row.last_name}` },
    { key: "placement_id", header: "Placement", render: (row) => shortId(row.placement_id) },
    { key: "fee_cleared", header: "Fee clearance", render: (row) =>
      row.fee_cleared === false ? <strong className="text-amber-800">Pending</strong> : row.fee_cleared ? "Cleared" : "—" },
    { key: "roster_status", header: "Roster status", render: () => "Included" },
    { key: "correction_reason", header: "Correction audit", render: (row) => row.correction_reason ? `${row.correction_reason} · ${row.corrected_at ? new Date(row.corrected_at).toLocaleDateString() : ""}` : "Original roster entry" },
  ];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-lg font-semibold text-slate-900">Examination roster</h3>
          <p className="text-sm text-slate-600">{query.data?.meta ? `${query.data.meta.total} learners` : "Roster membership is determined by backend historical-placement rules."}</p></div>
        {examination.status !== "CLOSED" && <button className="btn-secondary inline-flex items-center gap-2" onClick={() => setConfirmInitialize(true)}>
          <Users size={16} aria-hidden="true" /> Initialize from placements
        </button>}
      </div>
      <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Initialization adds eligible learners from historical placements and preserves existing roster history. It does not remove learners. Corrections require a reason and are restricted to draft examinations.</p>
      <p className="text-xs text-slate-600">The backend's add-roster endpoint accepts no caller-supplied audit reason, so this UI exposes audited corrections to existing rows but not direct roster additions.</p>
      <label className="block max-w-md text-sm font-medium text-slate-700">Search roster
        <input className="input-field mt-1" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} />
      </label>
      {query.isLoading && <p role="status">Loading examination roster…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && <>
        <DataTable data={rows} columns={columns} emptyMessage="No learners are in this examination roster."
          actions={examination.status === "DRAFT" ? (row) => <button className="btn-secondary" onClick={() => setCorrection(row)}>Correct entry</button> : undefined} />
        <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />
      </>}
      {confirmInitialize && <ConfirmAction title="Initialize roster" description="Initialize from active historical placements overlapping this examination period. Existing roster entries are preserved; the operation may add eligible learners."
        action={() => examinationsApi.initializeRoster(examination.id, classId)}
        onClose={() => setConfirmInitialize(false)} onSuccess={() => setConfirmInitialize(false)} />}
      {correction && <RosterCorrectionDialog examination={examination} classId={classId} roster={correction} onClose={() => setCorrection(null)} />}
    </section>
  );
}

function ClassConfiguration({ examination }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [section, setSection] = useState("subjects");
  const [subjectPage, setSubjectPage] = useState(1);
  const [subjectSearch, setSubjectSearch] = useState("");
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [manageSubject, setManageSubject] = useState(null);
  const [weightSubject, setWeightSubject] = useState(null);
  const query = useQuery({
    queryKey: ["examinations", "classes", examination.id, pageNumber, search],
    queryFn: () => examinationsApi.classes(examination.id, examinationPageParams(pageNumber, search)),
  });
  const allClassesQuery = useQuery({
    queryKey: ["examinations", "all-classes", examination.id],
    queryFn: () => loadAllPages((params) => examinationsApi.classes(examination.id, params)),
  });
  const allClassIds = (allClassesQuery.data || []).map((item) => item.class_id);
  const participantDetails = useQueries({ queries: allClassIds.map((id) => ({
    queryKey: ["academic", "class", id],
    queryFn: () => academicApi.class(id),
    enabled: Boolean(id),
  })) });
  const classRows = rowsOf(query.data);
  const selectedDetails = participantDetails.find((item) => item.data?.data?.id === selectedClassId)?.data?.data;
  const selectedRow = allClassesQuery.data?.find((item) => item.class_id === selectedClassId);
  const subjectsQuery = useQuery({
    queryKey: ["examinations", "subjects", examination.id, selectedClassId, subjectPage, subjectSearch],
    queryFn: () => examinationsApi.subjects(examination.id, selectedClassId, examinationPageParams(subjectPage, subjectSearch)),
    enabled: Boolean(selectedClassId),
  });
  const subjectRows = rowsOf(subjectsQuery.data);
  const closed = examination.status === "CLOSED";
  const columns = [
    { key: "class_name", header: "Class" },
    { key: "class_id", header: "Class ID", render: (row) => shortId(row.class_id) },
    { key: "academic_year_id", header: "Academic year", render: (row) => shortId(row.academic_year_id) },
  ];
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-semibold text-slate-900">Participating classes</h2>
          <p className="text-sm text-slate-600">Each class has separate subject configuration, papers, roster and results.</p></div>
        {!closed && <button className="btn-primary inline-flex items-center gap-2" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" /> Add class</button>}
      </div>
      {closed && <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">This examination is closed. Core configuration is read-only.</p>}
      {allClassesQuery.isError && <ErrorMessage error={allClassesQuery.error} />}
      {allClassesQuery.isSuccess && new Set(participantDetails.filter((item) => item.isSuccess).map((item) => item.data.data.division_id)).size > 1 &&
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Existing participation includes more than one division. New classes are blocked until the backend configuration is reviewed.</p>}
      <label className="block max-w-md text-sm font-medium text-slate-700">Search participating classes
        <input className="input-field mt-1" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} />
      </label>
      {query.isLoading && <p role="status">Loading participating classes…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && <>
        <DataTable data={classRows} columns={columns} emptyMessage="No classes participate in this examination."
          actions={(row) => <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={() => { setSelectedClassId(row.class_id); setSection("subjects"); }}>Configure class</button>
            {!closed && <button className="btn-danger" onClick={() => setRemoveTarget(row)}>Remove</button>}
          </div>} />
        <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />
      </>}

      {selectedClassId && selectedRow && <section className="space-y-4 rounded-xl border border-blue-200 bg-white p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-lg font-semibold text-slate-900">{selectedRow.class_name}</h3>
            <p className="text-xs text-slate-600">Class-specific examination scope · {selectedDetails?.division_code || "Loading division"} division · {selectedRow.academic_year_id}</p></div>
          <button className="btn-secondary" onClick={() => setSelectedClassId("")}>Close class configuration</button>
        </header>
        <nav aria-label={`${selectedRow.class_name} configuration`} className="flex flex-wrap gap-2">
          <button className={section === "subjects" ? "btn-primary" : "btn-secondary"} aria-current={section === "subjects" ? "page" : undefined} onClick={() => setSection("subjects")}>Subjects & papers</button>
          <button className={section === "roster" ? "btn-primary" : "btn-secondary"} aria-current={section === "roster" ? "page" : undefined} onClick={() => setSection("roster")}>Learner roster</button>
        </nav>
        {section === "subjects" && <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h4 className="font-semibold text-slate-900">Configured subjects</h4><p className="text-sm text-slate-600">Subjects must come from this class’s active canonical offerings.</p></div>
            {!closed && <button className="btn-secondary inline-flex items-center gap-1" onClick={() => setShowAddSubject(true)}><Plus size={15} aria-hidden="true" /> Add offered subject</button>}
          </div>
          <label className="block max-w-md text-sm font-medium text-slate-700">Search configured subjects
            <input className="input-field mt-1" maxLength={120} value={subjectSearch} onChange={(event) => { setSubjectSearch(event.target.value); setSubjectPage(1); }} />
          </label>
          {subjectsQuery.isLoading && <p role="status">Loading configured subjects…</p>}
          <ErrorMessage error={subjectsQuery.error} />
          {subjectsQuery.isSuccess && <>
            <DataTable data={subjectRows} columns={[
              { key: "subject_code", header: "Code" },
              { key: "subject_name", header: "Subject" },
              { key: "class_subject_allocation_id", header: "Canonical offering", render: (row) => shortId(row.class_subject_allocation_id) },
            ]} emptyMessage="No subjects are configured for this class examination."
              actions={(row) => <div className="flex flex-wrap gap-2">
                <button className="btn-secondary" onClick={() => setManageSubject(row)}>Manage papers</button>
                {!closed && <button className="btn-secondary" onClick={() => setWeightSubject(row)}>Assessment weights</button>}
              </div>} />
            <Pagination meta={subjectsQuery.data.meta} page={subjectPage} setPage={setSubjectPage} />
          </>}
          {manageSubject && <Dialog title={`${manageSubject.subject_code} · ${manageSubject.subject_name}`} onClose={() => setManageSubject(null)}>
            <PaperManagement examination={examination} classId={selectedClassId} subject={manageSubject} canConfigure={!closed} />
            <button className="btn-secondary" onClick={() => setManageSubject(null)}>Close subject</button>
          </Dialog>}
          {weightSubject && <WeightSchemeEditor examination={examination} classId={selectedClassId} subject={weightSubject} onClose={() => setWeightSubject(null)} />}
        </div>}
        {section === "roster" && <RosterManagement examination={examination} classId={selectedClassId} />}
      </section>}

      {showAdd && <AddClassDialog examination={examination} participantDetails={participantDetails}
        participantsLoading={allClassesQuery.isLoading} participantsError={allClassesQuery.error}
        onClose={() => setShowAdd(false)} />}
      {showAddSubject && <AddSubjectDialog examination={examination} classId={selectedClassId} onClose={() => setShowAddSubject(false)} />}
      {removeTarget && <ConfirmAction title="Remove class participation"
        description="Remove this class from the examination? The backend blocks removal when subjects, roster entries or assessment history depend on this participation."
        action={() => examinationsApi.removeClass(examination.id, removeTarget.class_id)}
        onClose={() => setRemoveTarget(null)} onSuccess={() => { setRemoveTarget(null); if (selectedClassId === removeTarget.class_id) setSelectedClassId(""); }} />}
    </section>
  );
}

function AssessmentWeights({ examination }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [selectedSchemeId, setSelectedSchemeId] = useState("");
  const query = useQuery({
    queryKey: ["examinations", "weights", examination.id, pageNumber],
    queryFn: () => examinationsApi.weights(examination.id, { page: pageNumber, limit: PAGE_SIZE }),
  });
  const schemeDetailQuery = useQuery({
    queryKey: ["examinations", examination.id, "weight-scheme", selectedSchemeId],
    queryFn: () => examinationsApi.weightScheme(examination.id, selectedSchemeId),
    enabled: Boolean(selectedSchemeId),
  });
  const schemeDetail = schemeDetailQuery.data?.data;
  // Keyed query plus this guard ensure switching schemes never renders
  // the previous scheme's allocations under the newly selected scheme.
  const showSchemeDetail = Boolean(selectedSchemeId) && schemeDetail?.id === selectedSchemeId;
  const schemes = rowsOf(query.data);
  const offeringQueries = useQueries({ queries: [...new Set(schemes.map((scheme) => scheme.class_subject_allocation_id))].map((id) => ({
    queryKey: ["teaching", "offering", id],
    queryFn: () => teachingApi.offering(id),
  })) });
  const offeringNames = new Map([...new Set(schemes.map((scheme) => scheme.class_subject_allocation_id))]
    .map((id, index) => [id, offeringQueries[index]?.data?.data]));
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div><h2 className="text-xl font-semibold text-slate-900">Assessment weight schemes</h2>
        <p className="text-sm text-slate-600">Schemes are versioned, finalized at creation, effective only in the future, and immutable after finalization. Saved allocations are read-only — create a new version to change percentages.</p></div>
      {query.isLoading && <p role="status">Loading weight schemes…</p>}
      <ErrorMessage error={query.error} />
      {query.isSuccess && <>
        <DataTable data={schemes} emptyMessage="No weight schemes are linked to this examination."
          columns={[
            { key: "version", header: "Version" },
            { key: "offering", header: "Class · subject offering", render: (row) => {
              const offering = offeringNames.get(row.class_subject_allocation_id);
              return offering ? `${offering.class_name} · ${offering.subject_code} ${offering.subject_name}` : shortId(row.class_subject_allocation_id);
            } },
            { key: "status", header: "Status" },
            { key: "effective_from", header: "Effective from" },
            { key: "effective_to", header: "Effective to", render: (row) => row.effective_to || "Open-ended" },
          ]}
          actions={(row) => (
            <button type="button" className="btn-secondary" aria-label={`View allocations for version ${row.version}`}
              onClick={() => setSelectedSchemeId(row.id)}>
              View allocations
            </button>
          )} />
        <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />
      </>}
      {selectedSchemeId && (
        <Dialog title={`Weight scheme version ${schemeDetail?.version ?? ""}`} onClose={() => setSelectedSchemeId("")}>
          {schemeDetailQuery.isLoading && <p role="status">Loading scheme details…</p>}
          <ErrorMessage error={schemeDetailQuery.error} />
          {showSchemeDetail && <>
            <dl className="mb-4 grid gap-3 sm:grid-cols-2">
              <DetailItem label="Version">{schemeDetail.version}</DetailItem>
              <DetailItem label="Status">{schemeDetail.status}</DetailItem>
              <DetailItem label="Effective from">{schemeDetail.effective_from || "—"}</DetailItem>
              <DetailItem label="Effective to">{schemeDetail.effective_to || "Open-ended"}</DetailItem>
              <DetailItem label="Finalized">{schemeDetail.finalized_at ? new Date(schemeDetail.finalized_at).toLocaleString() : "—"}</DetailItem>
              <DetailItem label="Offering">{offeringNames.get(schemeDetail.class_subject_allocation_id)
                ? `${offeringNames.get(schemeDetail.class_subject_allocation_id).class_name} · ${offeringNames.get(schemeDetail.class_subject_allocation_id).subject_code} ${offeringNames.get(schemeDetail.class_subject_allocation_id).subject_name}`
                : shortId(schemeDetail.class_subject_allocation_id)}</DetailItem>
            </dl>
            <p className="mb-3 text-xs text-slate-500">
              Saved allocations for this scheme version. Allocations may span examinations in the same term and offering; values are displayed exactly as stored.
            </p>
            <DataTable data={schemeDetail.allocations ?? []} emptyMessage="No allocation rows were returned for this scheme."
              columns={[
                { key: "subject_name", header: "Assessment period / subject", render: (row) => row.subject_name },
                { key: "subject_code", header: "Subject code", render: (row) => row.subject_code },
                { key: "weight_percentage", header: "Saved weight", render: (row) => `${row.weight_percentage}%` },
              ]} />
          </>}
        </Dialog>
      )}
    </section>
  );
}

export default function ExaminationDetail() {
  const { examinationId } = useParams();
  const navigate = useNavigate();
  const [section, setSection] = useState("overview");
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState("");
  const query = useQuery({
    queryKey: ["examinations", "detail", examinationId],
    queryFn: () => examinationsApi.get(examinationId),
  });
  const examination = query.data?.data;
  const termQuery = useQuery({
    queryKey: ["academic", "term", examination?.term_id],
    queryFn: () => academicApi.term(examination.term_id),
    enabled: Boolean(examination?.term_id),
  });
  const yearQuery = useQuery({
    queryKey: ["academic", "year", examination?.academic_year_id],
    queryFn: () => academicApi.year(examination.academic_year_id),
    enabled: Boolean(examination?.academic_year_id),
  });
  if (query.isLoading) return <main className="mx-auto max-w-7xl p-6"><p role="status">Loading examination…</p></main>;
  if (query.isError) return <main className="mx-auto max-w-7xl space-y-4 p-6"><ErrorMessage error={query.error} /><button className="btn-secondary" onClick={() => navigate("/examinations")}>Back to examinations</button></main>;
  if (!examination) return null;
  const closed = examination.status === "CLOSED";
  const actionTitle = action === "activate" ? "Activate examination" : "Close examination";
  const actionDescription = action === "activate"
    ? "Activate this examination? Draft-only roster corrections will no longer be possible. Confirm that its participating classes and configuration are ready."
    : "Close this examination? Closed examinations and core configuration cannot be edited or reopened.";
  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="space-y-4">
        <button className="inline-flex items-center gap-2 text-sm font-medium text-blue-800 hover:underline" onClick={() => navigate("/examinations")}>
          <ArrowLeft size={16} aria-hidden="true" /> All examinations
        </button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h1 className="break-words text-2xl font-bold text-slate-900">{examination.title}</h1><StatusBadge status={examination.status} /></div>
            <p className="mt-1 text-sm text-slate-600">{yearQuery.data?.data?.name || shortId(examination.academic_year_id)} · {termQuery.data?.data?.name || shortId(examination.term_id)} · {examination.starts_on || "Unscheduled"} – {examination.ends_on || "Unscheduled"}</p></div>
          <div className="flex flex-wrap gap-2">
            {!closed && <button className="btn-secondary" onClick={() => setEditing(true)}>Edit details</button>}
            {examination.status === "DRAFT" && <button className="btn-primary" onClick={() => setAction("activate")}>Activate</button>}
            {examination.status === "ACTIVE" && <button className="btn-danger" onClick={() => setAction("close")}>Close examination</button>}
          </div>
        </div>
      </header>
      <ClearanceSettings key={`${examination.id}-${examination.fee_clearance_policy}`} examination={examination} />

      <nav aria-label="Examination sections" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button className={section === "overview" ? "btn-primary" : "btn-secondary"} aria-current={section === "overview" ? "page" : undefined} onClick={() => setSection("overview")}>Overview</button>
        <button className={section === "classes" ? "btn-primary" : "btn-secondary"} aria-current={section === "classes" ? "page" : undefined} onClick={() => setSection("classes")}>Classes & configuration</button>
        <button className={section === "weights" ? "btn-primary" : "btn-secondary"} aria-current={section === "weights" ? "page" : undefined} onClick={() => setSection("weights")}><ClipboardCheck size={15} aria-hidden="true" className="mr-1 inline" /> Assessment weights</button>
      </nav>
      {section === "overview" && <ExaminationOverview examination={examination} term={termQuery.data?.data} year={yearQuery.data?.data} />}
      {section === "classes" && <ClassConfiguration examination={examination} />}
      {section === "weights" && <AssessmentWeights examination={examination} />}
      {editing && <ExaminationForm record={examination} onClose={() => setEditing(false)} />}
      {action && <ConfirmAction title={actionTitle} description={actionDescription}
        action={() => action === "activate" ? examinationsApi.activate(examination.id) : examinationsApi.close(examination.id)}
        onClose={() => setAction("")} onSuccess={() => setAction("")} />}
    </main>
  );
}


function ClearanceSettings({ examination }) {
  const current = examination.fee_clearance_policy ?? "NONE";
  const [policy, setPolicy] = useState(current);
  const save = useExaminationMutation("Fee clearance updated.");
  const closed = examination.status === "CLOSED";
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Examination and assessment clearance</h2>
      <p className="my-2 max-w-3xl text-sm text-slate-600">
        Each required invoice must exist and be fully paid. Pending learners stay on the roster.
        Their assessments and final paper submission are locked until clearance.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="fee-policy" className="text-sm font-medium">Required fees</label>
        <select id="fee-policy" className="rounded-lg border border-slate-300 p-2" value={policy}
          disabled={closed || save.isPending} onChange={(event) => setPolicy(event.target.value)}>
          <option value="NONE">None — open to everyone</option>
          <option value="SCHOOL">School fees for this term</option>
          <option value="EXAM">Exam fees for this examination</option>
          <option value="BOTH">Both school and exam fees</option>
        </select>
        {!closed && <button type="button" className="btn-primary" disabled={save.isPending || policy === current}
          onClick={() => save.mutate(() => examinationsApi.setClearance(examination.id, policy))}>
          Save clearance
        </button>}
      </div>
      {save.isError && <ErrorMessage error={save.error} />}
    </section>
  );
}
