import Modal from "./Modal.jsx";

/**
 * Shared confirmation dialog.
 * Defaults preserve the historical behaviour (danger tone, "Delete"
 * label) so existing callers need no changes; new callers should pass
 * explicit confirmLabel/tone (e.g. Publish/primary, Withdraw/danger).
 * While `isLoading`, both buttons are disabled so the action cannot be
 * submitted twice, and the dialog cannot be dismissed via its buttons.
 */
const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  description,
  isLoading = false,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  tone = "danger",
}) => (
  <Modal
    isOpen={isOpen}
    onClose={isLoading ? undefined : onClose}
    title={title}
    description={description}
    maxWidth="max-w-sm"
  >
    {message && <p className="text-sm text-gray-600 mb-4">{message}</p>}
    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        disabled={isLoading}
        className="btn-secondary w-full sm:w-auto justify-center"
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={isLoading}
        className={`${tone === "danger" ? "btn-danger" : "btn-primary"} w-full sm:w-auto justify-center`}
      >
        {isLoading ? `${confirmLabel}…` : confirmLabel}
      </button>
    </div>
  </Modal>
);

export default ConfirmDialog;
