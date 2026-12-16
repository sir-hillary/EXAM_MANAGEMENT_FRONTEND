/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CalendarDays, ClipboardCheck, Eye, Lock, RefreshCw } from "lucide-react";

import { attendanceApi, cleanAttendanceParams, learnerPortalApi } from "../../api";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { validateAttendanceRecords } from "./attendanceSchemas";

const today = new Date().toISOString().slice(0, 10);
const rolesFor = (role, roles) => new Set([role, ...(roles || [])].filter(Boolean));
const isStaff = (role, roles) => ["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"].some((value) => rolesFor(role, roles).has(value));
const isAdmin = (role, roles) => ["admin", "SCHOOL_ADMIN"].some((value) => rolesFor(role, roles).has(value));
const unwrap = (response) => response?.data ?? response ?? [];
const displayName = (item) => item?.display_name || item?.name || item?.learner_name || [item?.first_name, item?.last_name].filter(Boolean).join(" ") || item?.admission_number || item?.learner_id || "Learner";
const className = (item) => item?.name || item?.class_name || item?.label || item?.id || "";
const statusClass = {
  DRAFT: "bg-amber-100 text-amber-800",
  SUBMITTED: "bg-green-100 text-green-800",
  REOPENED: "bg-blue-100 text-blue-800",
  PRESENT: "bg-green-100 text-green-800",
  ABSENT: "bg-red-100 text-red-800",
  LATE: "bg-amber-100 text-amber-800",
  EXCUSED: "bg-purple-100 text-purple-800",
};

const EmptyState = ({ children }) => <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">{children}</div>;
const Pagination = ({ meta, page, onPageChange }) => meta?.total_pages > 1 ? (
  <div className="flex items-center justify-between border-t border-gray-100 p-3 text-xs text-gray-500">
    <span>Page {meta.page || page} of {meta.total_pages} · {meta.total} records</span>
    <div className="flex gap-2">
      <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button>
      <button type="button" className="btn-secondary" disabled={page >= meta.total_pages} onClick={() => onPageChange(page + 1)}>Next</button>
    </div>
  </div>
) : null;

const cleanRecord = ({ learner_id, status, reason, arrival_time }) => ({
  learner_id,
  status,
  ...(reason?.trim() ? { reason: reason.trim() } : {}),
  ...(arrival_time ? { arrival_time } : {}),
});

const buildRecords = (registerRecords = [], roster = []) => {
  const existing = new Map(registerRecords.map((record) => [record.learner_id, { ...record, fromRoster: false }]));
  const merged = roster.map((learner) => ({
    ...learner,
    ...(existing.get(learner.learner_id) || {}),
    fromRoster: true,
  }));
  for (const record of registerRecords) {
    if (!merged.some((item) => item.learner_id === record.learner_id)) merged.push({ ...record, fromRoster: false });
  }
  return merged;
};

const sameRecords = (left, right) => JSON.stringify(left.map(cleanRecord)) === JSON.stringify(right.map(cleanRecord));

const fetchAllRosterPages = async (classId, attendanceDate) => {
  const first = await attendanceApi.listClassLearners(classId, { page: 1, limit: 100, attendance_date: attendanceDate });
  const rows = [...(first.data || [])];
  for (let page = 2; page <= (first.meta?.total_pages || 1); page += 1) {
    const next = await attendanceApi.listClassLearners(classId, { page, limit: 100, attendance_date: attendanceDate });
    rows.push(...(next.data || []));
  }
  return { data: rows, meta: first.meta };
};

const RecordEditor = ({ register, roster, onSaved }) => {
  const { role, roles } = useAuth();
  const queryClient = useQueryClient();
  const editable = register?.status === "DRAFT" || register?.status === "REOPENED";
  const initialRecords = useMemo(() => buildRecords(register?.records || [], roster), [register, roster]);
  const [records, setRecords] = useState(initialRecords);
  const [savedRecords, setSavedRecords] = useState(initialRecords);
  const [reopenReason, setReopenReason] = useState("");
  const [confirmKind, setConfirmKind] = useState(null);

  useEffect(() => {
    setRecords(initialRecords);
    setSavedRecords(initialRecords);
  }, [initialRecords]);

  const payload = () => ({ records: records.map(cleanRecord) });
  const dirty = editable && !sameRecords(records, savedRecords);
  const saveRecords = async () => {
    const response = await attendanceApi.updateRecords(register.id, payload());
    const saved = unwrap(response);
    setSavedRecords(records);
    onSaved(saved);
    return response;
  };
  const saveMutation = useMutation({
    mutationFn: saveRecords,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance", "registers"] });
      toast.success("Attendance records saved");
    },
    onError: (error) => toast.error(error.message || "Could not save attendance"),
  });
  const submitMutation = useMutation({
    mutationFn: async () => {
      if (dirty) {
        try {
          await saveRecords();
        } catch (error) {
          error.attendanceStage = "save";
          throw error;
        }
      }
      try {
        return await attendanceApi.submitRegister(register.id);
      } catch (error) {
        error.attendanceStage = "submit";
        throw error;
      }
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["attendance", "registers"] });
      onSaved(unwrap(response));
      toast.success("Register submitted");
    },
    onError: (error) => toast.error(error.attendanceStage === "save" ? "Attendance could not be saved; the register was not submitted." : error.message || "Could not submit register"),
  });
  const reopenMutation = useMutation({
    mutationFn: () => attendanceApi.reopenRegister(register.id, { reason: reopenReason.trim() }),
    onSuccess: (response) => {
      setReopenReason("");
      queryClient.invalidateQueries({ queryKey: ["attendance", "registers"] });
      onSaved(unwrap(response));
      toast.success("Register reopened");
    },
    onError: (error) => toast.error(error.message || "Could not reopen register"),
  });

  const setRecord = (index, field, value) => setRecords((current) => current.map((record, itemIndex) => itemIndex === index
    ? { ...record, [field]: value, ...(field === "status" && value !== "LATE" ? { arrival_time: "" } : {}) }
    : record));
  const validate = () => {
    const error = validateAttendanceRecords(records);
    if (error) toast.error(error);
    return !error;
  };
  const save = () => {
    if (validate()) saveMutation.mutate();
  };
  const submit = () => {
    if (!validate()) return;
    if (!records.length) return toast.error("Add at least one attendance record before submitting.");
    setConfirmKind("submit");
  };
  const reopen = () => {
    if (!reopenReason.trim() || reopenReason.trim().length > 500) return toast.error("A reopening reason between 1 and 500 characters is required.");
    setConfirmKind("reopen");
  };
  const confirmAction = () => {
    if (confirmKind === "submit") submitMutation.mutate();
    if (confirmKind === "reopen") reopenMutation.mutate();
    setConfirmKind(null);
  };
  const busy = saveMutation.isPending || submitMutation.isPending || reopenMutation.isPending;

  return (
    <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-col gap-2 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-gray-900">{register.class_name || register.class?.name || "Attendance register"}</h2>
          <p className="text-xs text-gray-500">{register.attendance_date} · {records.length} eligible learner{records.length === 1 ? "" : "s"}</p>
        </div>
        <span className={`badge ${statusClass[register.status] || "bg-gray-100 text-gray-700"}`}>{register.status}</span>
      </div>
      {!roster.length && !register.records?.length ? <EmptyState>No eligible learners were found for this class and attendance date.</EmptyState> : (
        <div className="overflow-x-auto">
          <table className="table-compact w-full">
            <thead><tr><th>Learner</th><th>Status</th><th>Reason</th><th>Arrival time</th></tr></thead>
            <tbody>{records.map((record, index) => (
              <tr key={record.learner_id || index}>
                <td>{displayName(record)}{record.fromRoster === false && <span className="ml-2 text-xs text-amber-700">Existing record</span>}</td>
                <td><select aria-label={`Status for ${displayName(record)}`} className="input-field min-w-32" value={record.status || ""} disabled={!editable} onChange={(event) => setRecord(index, "status", event.target.value)}>
                  <option value="">Select</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option>
                </select></td>
                <td><input aria-label={`Reason for ${displayName(record)}`} maxLength={500} className="input-field min-w-40" value={record.reason || ""} disabled={!editable} onChange={(event) => setRecord(index, "reason", event.target.value)} placeholder={record.status === "PRESENT" ? "Optional" : "Required"} /></td>
                <td><input aria-label={`Arrival time for ${displayName(record)}`} type="time" step="1" className="input-field min-w-32" value={record.arrival_time || ""} disabled={!editable || record.status !== "LATE"} onChange={(event) => setRecord(index, "arrival_time", event.target.value)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="flex flex-col gap-2 border-t border-gray-100 p-4 sm:flex-row sm:items-center">
        {editable && <><button type="button" className="btn-primary" disabled={busy || !dirty} onClick={save}><ClipboardCheck size={15} />Save records</button><button type="button" className="btn-primary" disabled={busy} onClick={submit}><Lock size={15} />Submit register</button>{dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}</>}
        {isAdmin(role, roles) && register.status === "SUBMITTED" && <><input aria-label="Reopen reason" maxLength={500} className="input-field sm:max-w-xs" value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} placeholder="Reason for reopening" /><button type="button" className="btn-secondary" disabled={busy} onClick={reopen}><RefreshCw size={15} />Reopen</button></>}
        {!editable && register.status === "SUBMITTED" && <span className="text-xs text-gray-500">Submitted registers are locked.</span>}
      </div>
      <ConfirmDialog
        isOpen={confirmKind !== null}
        onClose={() => setConfirmKind(null)}
        onConfirm={confirmAction}
        title={confirmKind === "reopen" ? "Reopen register" : "Submit register"}
        message={
          confirmKind === "reopen"
            ? "Reopen this submitted register for correction?"
            : "Submit this register? It will be locked until an administrator reopens it."
        }
        confirmLabel={confirmKind === "reopen" ? "Reopen" : "Submit register"}
        tone={confirmKind === "reopen" ? "danger" : "primary"}
        isLoading={confirmKind === "reopen" ? reopenMutation.isPending : submitMutation.isPending}
      />
    </section>
  );
};

const StaffAttendance = ({ admin }) => {
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: "", date_from: "", date_to: "", class_id: "" });
  const [classPage, setClassPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [newRegister, setNewRegister] = useState({ class_id: "", attendance_date: today });
  const queryClient = useQueryClient();
  const classesQuery = useQuery({
    queryKey: ["attendance", "classes", classPage],
    queryFn: () => attendanceApi.listClasses({ page: classPage, limit: 100 }),
  });
  const registersQuery = useQuery({
    queryKey: ["attendance", "registers", filters],
    queryFn: () => attendanceApi.listRegisters(filters),
  });
  const detailQuery = useQuery({
    queryKey: ["attendance", "register", selectedId],
    queryFn: () => attendanceApi.getRegister(selectedId),
    enabled: Boolean(selectedId),
  });
  const detail = detailQuery.data ? unwrap(detailQuery.data) : null;
  const rosterQuery = useQuery({
    queryKey: ["attendance", "roster", detail?.class_id, detail?.attendance_date],
    queryFn: () => fetchAllRosterPages(detail.class_id, detail.attendance_date),
    enabled: Boolean(detail?.class_id && detail?.attendance_date),
  });
  const createMutation = useMutation({
    mutationFn: () => attendanceApi.createRegister(newRegister),
    onSuccess: (response) => {
      const register = unwrap(response);
      queryClient.invalidateQueries({ queryKey: ["attendance", "registers"] });
      setSelectedId(register.id);
      toast.success("Register opened");
    },
    onError: (error) => toast.error(error.message || "Could not open register"),
  });
  const classes = unwrap(classesQuery.data);
  const registers = unwrap(registersQuery.data);
  const classMeta = classesQuery.data?.meta;
  const roster = rosterQuery.data?.data || [];

  return <div className="space-y-5">
    <PageHeader title="Attendance" description={admin ? "Manage, correct, and reopen attendance registers." : "Open and submit attendance registers for your assigned classes."} />
    <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 font-semibold">Open a register</h2>
      {classesQuery.isLoading ? <p role="status" className="text-sm text-gray-500">Loading authorized classes…</p> : classesQuery.isError ? <p role="alert" className="text-sm text-red-700">Could not load authorized classes: {classesQuery.error.message}</p> : !classes.length ? <EmptyState>No authorized classes are available.</EmptyState> : <>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <label className="text-sm text-gray-700">Class
            <select aria-label="Attendance class" className="input-field mt-1 w-full" value={newRegister.class_id} onChange={(event) => setNewRegister({ ...newRegister, class_id: event.target.value })}><option value="">Select class</option>{classes.map((item) => <option key={item.id} value={item.id}>{className(item)}{item.grade_name ? ` · ${item.grade_name}` : ""}{item.division_name ? ` · ${item.division_name}` : ""}{item.academic_year_code ? ` · ${item.academic_year_code}` : ""}</option>)}</select>
          </label>
          <label className="text-sm text-gray-700">Attendance date
            <input aria-label="Attendance date" type="date" className="input-field mt-1 w-full" value={newRegister.attendance_date} onChange={(event) => setNewRegister({ ...newRegister, attendance_date: event.target.value })} />
          </label>
          <button type="button" className="btn-primary self-end justify-center" disabled={createMutation.isPending || !newRegister.class_id || !newRegister.attendance_date} onClick={() => createMutation.mutate()}><CalendarDays size={15} />Open register</button>
        </div>
        {classMeta?.total_pages > 1 && <Pagination meta={classMeta} page={classPage} onPageChange={(page) => setClassPage(page)} />}
      </>}
    </section>
    <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Registers</h2><button type="button" className="btn-secondary" onClick={() => registersQuery.refetch()}><RefreshCw size={15} />Refresh</button></div>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <input type="date" className="input-field" aria-label="From date" value={filters.date_from} onChange={(event) => setFilters({ ...filters, page: 1, date_from: event.target.value })} />
        <input type="date" className="input-field" aria-label="To date" value={filters.date_to} onChange={(event) => setFilters({ ...filters, page: 1, date_to: event.target.value })} />
        <select className="input-field" aria-label="Register status" value={filters.status} onChange={(event) => setFilters({ ...filters, page: 1, status: event.target.value })}><option value="">All statuses</option><option value="DRAFT">Draft</option><option value="SUBMITTED">Submitted</option><option value="REOPENED">Reopened</option></select>
        <select className="input-field" aria-label="Filter by class" value={filters.class_id} onChange={(event) => setFilters({ ...filters, page: 1, class_id: event.target.value })}><option value="">All classes</option>{classes.map((item) => <option key={item.id} value={item.id}>{className(item)}</option>)}</select>
      </div>
      {registersQuery.isLoading ? <EmptyState>Loading registers…</EmptyState> : registersQuery.isError ? <EmptyState>Could not load registers: {registersQuery.error.message}</EmptyState> : !registers.length ? <EmptyState>No attendance registers found.</EmptyState> : <div className="overflow-x-auto"><table className="table-compact w-full"><thead><tr><th>Class</th><th>Date</th><th>Status</th><th>Records</th><th /></tr></thead><tbody>{registers.map((register) => <tr key={register.id}><td>{register.class_name || register.class?.name || register.class_id}</td><td>{register.attendance_date}</td><td><span className={`badge ${statusClass[register.status] || "bg-gray-100"}`}>{register.status}</span></td><td>{register.record_count ?? "—"}</td><td><button type="button" className="btn-secondary" onClick={() => setSelectedId(register.id)}><Eye size={15} />Open</button></td></tr>)}</tbody></table><Pagination meta={registersQuery.data?.meta} page={filters.page} onPageChange={(page) => setFilters({ ...filters, page })} /></div>}
    </section>
    {detailQuery.isLoading && <EmptyState>Loading register…</EmptyState>}
    {detailQuery.isError && <EmptyState>Could not load register: {detailQuery.error.message}</EmptyState>}
    {rosterQuery.isLoading && detail && <EmptyState>Loading eligible learners…</EmptyState>}
    {rosterQuery.isError && <EmptyState>Could not load eligible learners: {rosterQuery.error.message}</EmptyState>}
    {detail && rosterQuery.isSuccess && <RecordEditor register={detail} roster={roster} onSaved={(register) => queryClient.setQueryData(["attendance", "register", selectedId], { data: register })} />}
  </div>;
};

const LearnerAttendance = ({ guardian }) => {
  const [filters, setFilters] = useState({ page: 1, limit: 20, date_from: "", date_to: "" });
  const [selectedLearner, setSelectedLearner] = useState("");
  const linkedLearnersQuery = useQuery({
    queryKey: ["attendance", "guardian-learners"],
    queryFn: () => learnerPortalApi.guardianLearners({ page: 1, limit: 100 }),
    enabled: guardian,
  });
  const linkedLearners = linkedLearnersQuery.data?.data ?? [];
  const selected = guardian ? linkedLearners.find((item) => item.id === selectedLearner) ?? linkedLearners[0] : null;
  const learnerId = guardian ? selected?.id : null;
  const params = cleanAttendanceParams({ page: filters.page, limit: filters.limit, date_from: filters.date_from, date_to: filters.date_to });
  const query = useQuery({
    queryKey: ["attendance", guardian ? "guardian" : "me", learnerId, params],
    queryFn: () => guardian ? attendanceApi.learnerRecords(learnerId, params) : attendanceApi.myRecords(params),
    enabled: !guardian || Boolean(learnerId),
  });
  const payload = unwrap(query.data);
  const records = Array.isArray(payload) ? payload : payload.records || [];
  const title = guardian ? "Linked learner attendance" : "My attendance";
  const meta = query.data?.meta || payload?.meta;
  return <div className="space-y-5">
    <PageHeader title={title} description={guardian ? "Select a learner returned by your verified guardian relationship." : "Your attendance records."} />
    <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-3">
        {guardian && <select className="input-field" aria-label="Linked learner" value={selected?.id || ""} onChange={(event) => { setSelectedLearner(event.target.value); setFilters({ ...filters, page: 1 }); }}><option value="">Select learner</option>{linkedLearners.map((item) => <option key={item.id} value={item.id}>{displayName(item)}{item.admission_number ? ` (${item.admission_number})` : ""}</option>)}</select>}
        <input type="date" className="input-field" aria-label="From date" value={filters.date_from} onChange={(event) => setFilters({ ...filters, page: 1, date_from: event.target.value })} />
        <input type="date" className="input-field" aria-label="To date" value={filters.date_to} onChange={(event) => setFilters({ ...filters, page: 1, date_to: event.target.value })} />
      </div>
      {guardian && linkedLearnersQuery.isError && <p role="alert" className="mt-3 text-sm text-red-700">Could not load verified linked learners: {linkedLearnersQuery.error.message}</p>}
      {guardian && !linkedLearners.length && !linkedLearnersQuery.isLoading && !linkedLearnersQuery.isError && <p className="mt-3 text-sm text-gray-500">No verified linked learners were returned.</p>}
    </section>
    {guardian && !learnerId ? <EmptyState>Select a linked learner to view attendance.</EmptyState> : query.isLoading ? <EmptyState>Loading attendance…</EmptyState> : query.isError ? <EmptyState>Could not load attendance: {query.error.message}</EmptyState> : !records.length ? <EmptyState>No attendance records found for this date range.</EmptyState> : <section className="rounded-lg border border-gray-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="table-compact w-full"><thead><tr><th>Date</th><th>Learner</th><th>Status</th><th>Reason</th><th>Arrival</th></tr></thead><tbody>{records.map((record, index) => <tr key={record.id || `${record.learner_id}-${record.attendance_date}-${index}`}><td>{record.attendance_date || record.date}</td><td>{displayName(selected || record)}</td><td><span className={`badge ${statusClass[record.status] || "bg-gray-100"}`}>{record.status}</span></td><td>{record.reason || "—"}</td><td>{record.arrival_time || "—"}</td></tr>)}</tbody></table></div><Pagination meta={meta} page={filters.page} onPageChange={(page) => setFilters({ ...filters, page })} /></section>}
  </div>;
};

const Attendance = () => {
  const { role, roles } = useAuth();
  const admin = isAdmin(role, roles);
  const staff = isStaff(role, roles);
  const guardian = rolesFor(role, roles).has("parent") || rolesFor(role, roles).has("PARENT") || rolesFor(role, roles).has("guardian") || rolesFor(role, roles).has("GUARDIAN") || rolesFor(role, roles).has("PARENT/GUARDIAN");
  return staff ? <StaffAttendance admin={admin} /> : <LearnerAttendance guardian={guardian} />;
};

export default Attendance;
