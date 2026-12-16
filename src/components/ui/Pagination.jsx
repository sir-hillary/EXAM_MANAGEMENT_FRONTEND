/**
 * Shared pagination control (promoted from AcademicCommon, extended with
 * first/last shortcuts). Accepts either `setPage` (AcademicCommon
 * convention) or `onPageChange` (feature convention). Renders nothing
 * when there is no pagination metadata or a single page is not forced:
 * callers that previously always showed the bar for empty totals keep
 * the count line when `meta` exists.
 */
const Pagination = ({ meta, page, setPage, onPageChange }) => {
  if (!meta) return null;
  const change = onPageChange ?? setPage;
  const totalPages = Math.max(meta.total_pages ?? 1, 1);
  const current = page ?? meta.page ?? 1;
  const go = (target) => change?.(Math.min(Math.max(target, 1), totalPages));

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-700">
      <span>
        {meta.total ?? 0} records · Page {current} of {totalPages}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-secondary"
          disabled={current <= 1}
          onClick={() => go(1)}
        >
          First
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={current <= 1}
          onClick={() => go(current - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={current >= totalPages}
          onClick={() => go(current + 1)}
        >
          Next
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={current >= totalPages}
          onClick={() => go(totalPages)}
        >
          Last
        </button>
      </div>
    </nav>
  );
};

export default Pagination;
