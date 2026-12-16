import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import DataTable from "../../components/ui/DataTable";
import { academicApi, learnerAccountsApi } from "../../api/academic.api.js";
import { schemas } from "./academicSchemas.js";
import { Dialog, ErrorMessage, Field, Pagination, RecordPicker } from "./AcademicCommon";
import { useAcademicMutation } from "./useAcademicMutation.js";

const effects = {
  INITIAL: "Create an initial placement without changing historical records.",
  TRANSFER: "Close the current placement the day before the effective date and create a placement in another class in the same year.",
  PROMOTION: "Close the current placement and create a placement in a higher grade in a later year within the same division.",
  REPETITION: "Close the current placement and create a placement in the same grade in a later year.",
  COMPLETION: "End the current placement on the effective date and deactivate the learner profile.",
  LEFT_SCHOOL: "Record leaving on the effective date, end the placement and deactivate the learner profile.",
};

function ActionForm({ id, action, onBack, onSaved }) {
  const [values, setValues] = useState(null);
  const [destination, setDestination] = useState(null);
  const isPlacement = action === "INITIAL" || action in effects;
  const isAccount = action === "account-activate" || action === "account-deactivate";
  const schema = action === "INITIAL" ? schemas.initial : isPlacement ? schemas.transition : schemas.reason;
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { operation: action, class_id: "", destination_class_id: "", starts_on: "", effective_on: "", reason: "" },
  });
  const mutation = useAcademicMutation((result) => {
    onSaved(isPlacement ? "Placement saved. Check current placement and history below." : "Account status updated.");
    onBack(result);
  });
  const submit = () => mutation.mutate(() => action === "INITIAL"
    ? academicApi.placeLearner(id, values)
    : isPlacement ? academicApi.transitionPlacement(id, values)
      : learnerAccountsApi.action(id, action === "account-activate" ? "activate" : "deactivate", values.reason));

  if (values) return <div className="space-y-4">
    <h3 className="font-semibold">Confirm {action.replaceAll("_", " ").toLowerCase()}</h3>
    <p>{isPlacement ? effects[action] : `This will ${action === "account-activate" ? "activate" : "deactivate"} the linked login account.`}</p>
    <dl className="space-y-1">
      {Object.entries(values).filter(([key]) => key !== "operation").map(([key, value]) =>
        <div key={key}><dt className="inline font-medium">{key.replaceAll("_", " ")}: </dt><dd className="inline break-all">
          {["class_id", "destination_class_id"].includes(key) && destination
            ? `${destination.name} · ${destination.grade_code} · ${destination.academic_year_code} (${value})` : value}
        </dd></div>)}
    </dl>
    <ErrorMessage error={mutation.error} />
    <div className="flex gap-2">
      <button className="btn-primary" disabled={mutation.isPending} onClick={submit}>{mutation.isPending ? "Saving…" : "Confirm"}</button>
      <button className="btn-secondary" disabled={mutation.isPending} onClick={() => setValues(null)}>Back</button>
    </div>
  </div>;
  return <form className="space-y-4" onSubmit={handleSubmit(setValues)} noValidate>
    <h3 className="font-semibold">{isAccount ? `${action === "account-activate" ? "Activate" : "Deactivate"} learner account` : action.replaceAll("_", " ").toLowerCase()}</h3>
    <p>{isPlacement ? effects[action] : "Provide an audit reason for this account change."}</p>
    {["INITIAL", "TRANSFER", "PROMOTION", "REPETITION"].includes(action) && <>
      <Controller name={action === "INITIAL" ? "class_id" : "destination_class_id"} control={control} render={({ field }) =>
        <RecordPicker label="Destination class" kind="classes" value={field.value} onChange={(value, item) => { field.onChange(value); setDestination(item); }} />} />
      {(errors.class_id || errors.destination_class_id) && <p role="alert" className="text-red-700">{(errors.class_id || errors.destination_class_id).message}</p>}
    </>}
    {isPlacement && <Field name={action === "INITIAL" ? "starts_on" : "effective_on"} label={action === "INITIAL" ? "Start date" : "Effective date"} type="date" register={register} errors={errors} />}
    <Field name="reason" label="Reason" type="textarea" maxLength={500} register={register} errors={errors} />
    <div className="flex gap-2">
      <button className="btn-primary">Review change</button>
      <button type="button" className="btn-secondary" onClick={() => onBack()}>Cancel</button>
    </div>
  </form>;
}

export default function LearnerDetail({ id, onClose, onEdit, onSaved }) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const learner = useQuery({ queryKey: ["academic", "detail", "learners", id], queryFn: () => academicApi.learner(id) });
  const account = useQuery({ queryKey: ["learner-account", id], queryFn: () => learnerAccountsApi.learner(id) });
  const current = useQuery({ queryKey: ["academic", "placement-current", id], queryFn: () => academicApi.placements(id, { page: 1, limit: 1 }) });
  const history = useQuery({ queryKey: ["academic", "placement-history", id, page], queryFn: () => academicApi.placements(id, { page, limit: 20 }) });
  const deactivate = useAcademicMutation(() => { setConfirmDeactivate(false); onSaved("Learner profile deactivated."); });
  const row = learner.data?.data;
  const active = current.data?.data[0]?.ends_on === null ? current.data.data[0] : null;
  return <Dialog title="Learner details" onClose={onClose} busy={deactivate.isPending}>
    {learner.isLoading && <p>Loading learner…</p>}
    <ErrorMessage error={learner.error} />
    {row && <>
      <div>
        <h3 className="text-lg font-semibold">{row.first_name} {row.last_name}</h3>
        <p>Admission: {row.admission_number} · Profile: {row.is_active ? "Active" : "Inactive"}</p>
        <p>Date of birth: {row.date_of_birth ? row.date_of_birth.slice(0, 10) : "Not provided"}</p>
      </div>
      {account.isLoading && <p>Loading account status…</p>}
      <ErrorMessage error={account.error} />
      {account.isSuccess && <p>Login account: {!account.data.data.account_id ? "Not linked" : `${account.data.data.account_email} (${account.data.data.account_is_active ? "active" : "inactive"})`}</p>}
      {current.isLoading && <p>Loading current placement…</p>}
      <ErrorMessage error={current.error} />
      {current.isSuccess && <div className="rounded-md bg-gray-50 p-3">
        <h3 className="font-semibold">Current placement</h3>
        {active ? <p>{active.class_name} · {active.grade_name} · {active.academic_year_code} · Since {active.starts_on}</p> : <p>No current placement.</p>}
      </div>}
      {!action && !confirmDeactivate && <>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => onEdit(row)}>Edit profile</button>
          {row.is_active && <button className="btn-danger" onClick={() => setConfirmDeactivate(true)}>Deactivate profile</button>}
          {account.data?.data.account_id && <button className="btn-secondary" onClick={() => setAction(account.data.data.account_is_active ? "account-deactivate" : "account-activate")}>
            {account.data.data.account_is_active ? "Deactivate login" : "Activate login"}
          </button>}
        </div>
        {row.is_active && current.isSuccess && <div className="flex flex-wrap gap-2">
          {!active ? <button className="btn-primary" onClick={() => setAction("INITIAL")}>Initial placement</button>
            : ["TRANSFER", "PROMOTION", "REPETITION", "COMPLETION", "LEFT_SCHOOL"].map((item) =>
              <button key={item} className="btn-secondary" onClick={() => setAction(item)}>{item.replaceAll("_", " ").toLowerCase()}</button>)}
        </div>}
      </>}
      {confirmDeactivate && <div className="space-y-3 rounded-md border border-red-200 p-3">
        <p>Deactivate this learner profile? The backend requires all current placements to be closed first. There is no profile reactivation endpoint.</p>
        <ErrorMessage error={deactivate.error} />
        <div className="flex gap-2">
          <button className="btn-danger" disabled={deactivate.isPending} onClick={() => deactivate.mutate(() => academicApi.deactivateLearner(id))}>Confirm deactivation</button>
          <button className="btn-secondary" disabled={deactivate.isPending} onClick={() => setConfirmDeactivate(false)}>Cancel</button>
        </div>
      </div>}
      {action && <ActionForm id={id} action={action} onBack={(result) => { if (result && action in effects) setPage(1); setAction(null); }} onSaved={onSaved} />}
      <section className="space-y-3">
        <h3 className="font-semibold">Placement history</h3>
        {history.isLoading && <p>Loading history…</p>}
        <ErrorMessage error={history.error} />
        {history.isSuccess && <>
          <DataTable data={history.data.data} columns={[
            { key: "class_name", header: "Class" }, { key: "academic_year_code", header: "Year" },
            { key: "starts_on", header: "Start" }, { key: "ends_on", header: "End", render: (item) => item.ends_on || "Current" },
            { key: "placement_reason", header: "Placement reason" }, { key: "ending_reason", header: "Ending", render: (item) => item.ending_reason ? `${item.ending_reason}: ${item.ending_reason_detail || ""}` : "—" },
          ]} emptyMessage="No placement history." />
          <Pagination meta={history.data.meta} page={page} setPage={setPage} />
        </>}
      </section>
    </>}
    <button className="btn-secondary" disabled={deactivate.isPending} onClick={onClose}>Close details</button>
  </Dialog>;
}
