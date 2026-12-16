/**
 * Consistent empty-data presentation. `icon` is a lucide component type
 * (optional), `action` is an optional ReactNode (usually a button).
 * Children, when provided, render as the description.
 */
const EmptyState = ({ title, description, icon: Icon, action, children }) => (
  <div className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-10 text-center">
    {Icon && (
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Icon size={18} aria-hidden="true" />
      </div>
    )}
    {title && <p className="text-sm font-medium text-gray-700">{title}</p>}
    {(description || children) && (
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">{description ?? children}</p>
    )}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export default EmptyState;
