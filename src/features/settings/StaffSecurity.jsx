import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import Dialog from "../../components/ui/Dialog";
import { accessApi } from "../../api/access.api";

export default function StaffSecurity({ name, account, status }) {
  const cache = useQueryClient();
  const [edit, setEdit] = useState(null);
  const login = useQuery({
    queryKey: ["staff-login", account],
    queryFn: () => accessApi.loginEmail(account),
    enabled: !!account,
    retry: false,
    gcTime: 0,
  });
  const changingEmail = edit?.action === "EMAIL";
  const change = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: input => changingEmail
      ? accessApi.replaceEmail(account, input)
      : accessApi.review(status.staff_id, input),
    onSuccess: async () => {
      toast.success(changingEmail ? "Login email changed." : "Access updated. Review responsibilities.");
      setEdit(null);
      await Promise.all(["staff-login","staff-account","access-history","access-directory","hr","teaching"]
        .map(key => cache.invalidateQueries({queryKey:[key]})));
    },
  });
  const reviewLabel = status?.access_approved ? "Suspend access" : "Reinstate access";
  function submit(event) {
    event.preventDefault();
    if (change.isPending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const reason = fields.get("reason").trim();
    if (!reason) return;
    if (!changingEmail) return change.mutate({...edit, reason});
    const new_email = fields.get("new_email").trim().toLowerCase();
    const confirm_email = fields.get("confirm_email").trim().toLowerCase();
    if (new_email !== confirm_email || new_email === edit.expected_email.toLowerCase()) {
      form.elements.confirm_email.setCustomValidity("Enter the same new email twice. It must differ from the current login.");
      form.reportValidity();
      return;
    }
    change.mutate({expected_email:edit.expected_email, new_email, confirm_email,
      identity_verified:fields.has("verified"), reason});
  }
  return <section className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm">
    <h3 className="font-semibold">Login security · {name}</h3>
    {status && <p>{status.employment_id ? status.access_approved ? "Employment access approved" : "Employment access suspended" : "No current appointment"}</p>}
    {login.isError && <button className="btn-secondary" onClick={() => login.refetch()}>Retry login details</button>}
    {login.isSuccess && <p className="break-all">{login.data.email} · {login.data.is_active ? "Enabled" : "Disabled"}</p>}
    <div className="flex flex-wrap gap-2">
      {login.isSuccess && login.data.account_id === account && <button className="btn-secondary"
        onClick={() => setEdit({action:"EMAIL", expected_email:login.data.email})}>Change login email</button>}
      {status?.employment_id && <button className="btn-secondary"
        disabled={!status.access_approved && status.teacher_active === false}
        onClick={() => setEdit({action:status.access_approved ? "SUSPEND" : "REINSTATE",
          employment_id:status.employment_id,expected_account_id:status.user_account_id})}>{reviewLabel}</button>}
    </div>
    {edit && <Dialog title={changingEmail ? "Change login email" : edit.action === "SUSPEND" ? "Suspend access" : "Reinstate access"}
      busy={change.isPending} onClose={() => { setEdit(null); change.reset(); }} width="md">
      <form onSubmit={submit} className="space-y-4">
        <strong>{name}</strong>
        <fieldset className="space-y-3" disabled={change.isPending}>
          {changingEmail ? <>
            <p className="break-words">Replacing {edit.expected_email} updates the staff contact and signs this account out everywhere. Only dedicated staff or teacher logins qualify.</p>
            {["new_email","confirm_email"].map((key,i) => <label key={key} className="block">
              {i ? "Confirm login email" : "New login email"}
              <input type="email" name={key} required maxLength={254} autoComplete="off" className="input-field"
                onChange={e => e.target.form.elements.confirm_email.setCustomValidity("")} />
            </label>)}
            <label className="flex items-center gap-3"><input type="checkbox" name="verified" required />
              I verified this person’s identity and new address.</label>
          </> : <p>This cancels pending invitations, signs out the linked account and clears its responsibilities.
            After reinstatement, grant each duty again. Employment records stay intact.</p>}
          <label className="block">Reason<textarea required name="reason" className="input-field" rows={3} maxLength={500}
            onChange={e => e.target.setCustomValidity(e.target.value.trim() ? "" : "Enter a reason.")} /></label>
        </fieldset>
        {change.isError && <p role="alert">{change.error.message}</p>}
        <button className="btn-danger w-full min-h-11" disabled={change.isPending}>{change.isPending ? "Saving…" : "Confirm change"}</button>
      </form>
    </Dialog>}
  </section>;
}
