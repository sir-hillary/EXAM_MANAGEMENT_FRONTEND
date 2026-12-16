import { cloneElement, isValidElement, useId } from "react";

/**
 * Labelled form field wrapper: associates the label with the control via
 * htmlFor/id, wires help/error text through aria-describedby, and sets
 * aria-invalid when an error is present. The child control keeps its own
 * props (React Hook Form's register() included); only id/describedby/
 * invalid are injected when the child doesn't already define them.
 */
const FormField = ({ label, htmlFor, required = false, helpText, error, children, className = "" }) => {
  const generatedId = useId();
  const id = htmlFor ?? generatedId;
  const helpId = helpText ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? id,
        "aria-describedby": children.props["aria-describedby"] ?? describedBy,
        ...(error ? { "aria-invalid": children.props["aria-invalid"] ?? true } : {}),
      })
    : children;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600">
          {label}
          {required && (
            <>
              {" "}
              <span aria-hidden="true" className="text-red-600">*</span>
              <span className="sr-only">(required)</span>
            </>
          )}
        </label>
      )}
      {control}
      {helpText && (
        <p id={helpId} className="mt-1 text-xs text-gray-500">
          {helpText}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
};

export default FormField;
