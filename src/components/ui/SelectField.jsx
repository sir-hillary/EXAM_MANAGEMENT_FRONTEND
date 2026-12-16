import { useId } from "react";

const SelectField = ({ label, error, helpText, children, id, ...props }) => {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = error ? `${selectId}-error` : undefined;
  const helpId = helpText ? `${selectId}-help` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-gray-600 mb-1">
          {label}
        </label>
      )}
      <select
        id={selectId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className="input-field"
        {...props}
      >
        {children}
      </select>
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

export default SelectField;
