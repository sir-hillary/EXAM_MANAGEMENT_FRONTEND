export default function Score({ value }) {
  if (value == null) return "—";
  return (
    <span className="inline-flex flex-col gap-1 text-right font-bold text-teal-800 tabular-nums">
      {value}%
      <span aria-hidden="true" className="w-20 overflow-hidden rounded-full bg-slate-200">
        <span
          className="block h-1.5 rounded-full bg-teal-600"
          style={{ width: Math.min(100, Math.max(0, Number(value))) + "%" }}
        />
      </span>
    </span>
  );
}
