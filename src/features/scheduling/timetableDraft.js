export const slotKey = ({ day_of_week, period }) => `${day_of_week}:${period}`;
export const indexEntries = entries => new Map(entries.map(entry => [slotKey(entry), entry]));

function upsert(entry) {
  const { day_of_week, period, teacher_id, class_subject_allocation_id, start_time, end_time } = entry;
  return { op: "upsert", day_of_week, period, teacher_id, class_subject_allocation_id,
    start_time, end_time, venue: entry.venue ?? null, notes: entry.notes ?? null };
}

// Diff against the snapshot taken when the editor opened, never against a refetch.
export function operationsFor(original, draft) {
  const operations = [];
  for (const [key, entry] of original) {
    if (!draft.has(key)) operations.push({
      op: "remove", entry_id: entry.id, day_of_week: entry.day_of_week, period: entry.period,
    });
  }
  for (const [key, entry] of draft) {
    const old = original.get(key);
    const operation = upsert(entry);
    if (!old || JSON.stringify(upsert(old)) !== JSON.stringify(operation)) operations.push(operation);
  }
  return operations;
}

export function periodTimes(entries) {
  const times = {};
  for (const { period, start_time, end_time } of entries) {
    const previous = times[period];
    if (previous === undefined) times[period] = { start_time, end_time };
    else if (previous && (start_time !== previous.start_time || end_time !== previous.end_time)) times[period] = null;
  }
  return times;
}

function interval(slot, target, times) {
  const source = target ?? times[slot.period];
  if (!source?.start_time || !source.end_time || source.start_time.slice(0, 5) >= source.end_time.slice(0, 5)) {
    throw new Error(`Set a start and later end time for period ${slot.period}.`);
  }
  return { start_time: source.start_time, end_time: source.end_time };
}

export function applyStroke(draft, from, to, { mode, brush, times, venue }) {
  const next = new Map(draft);
  if (mode === "move") {
    const source = draft.get(slotKey(from));
    const target = draft.get(slotKey(to));
    if (!source) throw new Error("Choose an occupied slot to move.");
    if (slotKey(from) === slotKey(to)) return draft;
    const destination = target ?? (from.period === to.period ? source : null);
    next.set(slotKey(to), { ...source, ...to, ...interval(to, destination, times) });
    if (target) next.set(slotKey(from), { ...target, ...from, ...interval(from, source, times) });
    else next.delete(slotKey(from));
    return next;
  }
  if (mode === "paint" && !brush) throw new Error("Choose a subject and teacher first.");
  for (let day = Math.min(from.day_of_week, to.day_of_week); day <= Math.max(from.day_of_week, to.day_of_week); day++) {
    for (let period = Math.min(from.period, to.period); period <= Math.max(from.period, to.period); period++) {
      const slot = { day_of_week: day, period };
      const key = slotKey(slot);
      const old = draft.get(key);
      if (mode === "erase") next.delete(key);
      else next.set(key, { ...old, ...slot, ...brush, ...interval(slot, old, times),
        venue: venue.trim() || old?.venue || null });
    }
  }
  return next;
}
