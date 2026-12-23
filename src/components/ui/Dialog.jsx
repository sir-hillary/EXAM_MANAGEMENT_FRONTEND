import { useEffect, useId, useRef } from "react";

/**
 * Shared dialog built on the native <dialog> element (promoted from the
 * AcademicCommon Dialog). Supports two usages:
 *  - Mounted dialog (Academic style): render only while open; omitted
 *    `isOpen` means "open for as long as mounted".
 *  - Controlled dialog: pass `isOpen` to keep it mounted and toggle via
 *    showModal()/close() (used by the Modal compatibility wrapper).
 * Escape (native cancel) and backdrop clicks close unless `busy`.
 * Focus moves into the dialog on open and returns to the previously
 * focused element on close/unmount.
 */
const WIDTH_CLASSES = {
  sm: "w-[min(94vw,24rem)]",
  md: "w-[min(94vw,28rem)]",
  lg: "w-[min(94vw,32rem)]",
  "2xl": "w-[min(94vw,42rem)]",
  xl: "w-[min(94vw,56rem)]",
};

export default function Dialog({
  title,
  description,
  onClose,
  children,
  busy = false,
  isOpen,
  maxWidth,
  fullscreen = false,
  headerAction,
  width = "2xl",
}) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const widthClass = WIDTH_CLASSES[maxWidth] ?? WIDTH_CLASSES[width] ?? WIDTH_CLASSES.lg;

  const dimensions = fullscreen
    ? "h-dvh w-screen max-h-none max-w-none rounded-none"
    : `${widthClass} max-h-[90vh] rounded-xl`;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    const controlled = isOpen !== undefined;
    const shouldOpen = controlled ? isOpen : true;
    const previouslyFocused = document.activeElement;
    if (shouldOpen && !dialog.open) {
      dialog.showModal();
      const focusTarget =
        dialog.querySelector("[autofocus]") ??
        dialog.querySelector("input, select, textarea, button, [tabindex]");
      (focusTarget ?? dialog).focus?.();
    } else if (!shouldOpen && dialog.open) {
      dialog.close();
    }
    return () => {
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus?.();
      }
    };
  }, [isOpen]);

  if (isOpen === false) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose?.();
      }}
      onClick={(event) => {
        // Backdrop clicks target the dialog element itself; internal
        // clicks target descendants and must not close.
        if (event.target === ref.current && !busy) onClose?.();
      }}
      className={`m-auto ${dimensions} overflow-y-auto p-0 shadow-xl backdrop:bg-black/50`}
    >
      <div className={`border-b border-gray-200 px-5 py-4 sticky top-0 bg-white ${headerAction ? "z-20 flow-root" : ""}`}>
        {headerAction && <div className="float-right ml-2">{headerAction}</div>}
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        {description && (
          <p id={descriptionId} className="mt-1 text-sm text-gray-600">
            {description}
          </p>
        )}
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </dialog>
  );
}
