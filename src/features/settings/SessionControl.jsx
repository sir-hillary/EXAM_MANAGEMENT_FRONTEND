import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { authApi } from "../../api";
import Dialog from "../../components/ui/Dialog";
import { useAuth } from "../../context/AuthContext";
import { canManage } from "./accessRules";

export default function SessionControl({ target, name }) {
  const { user, access, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const own = target === undefined;
  const title = own ? "Sign out on all devices" : "Force sign-out";
  const action = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: () => own ? authApi.logoutAll() : authApi.forceLogout(target, reason.trim()),
    onSuccess: ({ message }) => {
      setOpen(false);
      setReason("");
      toast.success(message);
      if (own) logout(true);
    },
  });
  if (!own && (!target || target === user.id || !canManage(access))) return null;
  return <>
    <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>{title}</button>
    {open && <Dialog title={title} width="md" busy={action.isPending}
      onClose={() => { setOpen(false); setReason(""); action.reset(); }}>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!action.isPending && (own || reason.trim())) action.mutate();
      }}>
        {own ? <p>You’ll need to sign in again on every device, including this one.</p> : <>
          <p className="break-words"><strong>{name}</strong> will need to sign in again on every device.
            The account and assigned responsibilities stay active.</p>
          <label className="block">Reason for sign-out
            <textarea className="input-field" required rows={3} maxLength={500}
              disabled={action.isPending} value={reason} onChange={e => setReason(e.target.value)} />
          </label>
        </>}
        {action.isError && <p role="alert">{action.error.message}</p>}
        <button className="btn-danger min-h-11 w-full" disabled={action.isPending || (!own && !reason.trim())}>
          {action.isPending ? "Signing out…" : "Confirm sign-out"}
        </button>
      </form>
    </Dialog>}
  </>;
}
