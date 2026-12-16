import Dialog from "./Dialog.jsx";

/**
 * Compatibility wrapper preserving the historical Modal API
 * ({ isOpen, onClose, title, children, maxWidth }) while delegating to
 * the shared native-dialog implementation. Existing call sites keep
 * working unchanged; new code should prefer Dialog directly.
 */
const WIDTH_BY_MAX_WIDTH = {
  "max-w-sm": "sm",
  "max-w-md": "md",
  "max-w-lg": "lg",
  "max-w-xl": "xl",
  "max-w-2xl": "2xl",
};

const Modal = ({ isOpen, onClose, title, description, children, maxWidth = "max-w-md" }) => (
  <Dialog
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    description={description}
    width={WIDTH_BY_MAX_WIDTH[maxWidth] ?? "md"}
  >
    {children}
  </Dialog>
);

export default Modal;
