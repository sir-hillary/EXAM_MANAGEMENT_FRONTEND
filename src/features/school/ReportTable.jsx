export default function ReportTable({ rows, columns }) {
  if (!rows.length) return <p className="text-center py-8 text-slate-500">No matching records.</p>;
  return (
    <div className="finance-report overflow-auto max-h-[60vh] rounded-lg border border-slate-200">
      <table className="w-full text-left text-sm whitespace-nowrap tabular-nums">
        <thead className="sticky top-0 bg-slate-100">
          <tr>
            {Object.keys(columns).map((x) => (
              <th key={x} scope="col" className="px-4 py-3 font-medium">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr className="hover:bg-blue-50" key={r.id ?? r.payment_id ?? r.learner_id ?? i}>
              {Object.entries(columns).map(([label, render]) => (
                <td data-label={label} className="px-4 py-3" key={label}>
                  {render(r) ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
