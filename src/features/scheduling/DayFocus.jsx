import { formatWeekday } from "./schedulingUtils";

export default function DayFocus({ days, day, onChange, entries }) {
  return (
    <div className="day-focus" role="group" aria-label="Visible weekdays">
      <button type="button" aria-pressed={!day} onClick={() => onChange(0)}>
        All days
      </button>
      {days.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={day === value}
          onClick={() => onChange(day === value ? 0 : value)}
        >
          {formatWeekday(value).slice(0, 3)}{" "}
          <span>{entries.filter((e) => e.day_of_week === value).length}</span>
        </button>
      ))}
    </div>
  );
}
