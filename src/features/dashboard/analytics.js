export function nairobiDay(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shiftDay(day, offset) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function dayLabel(day) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
}

// A report can have multiple rows per day, split by category, source and payment method.
export function dailySeries(rows, from, days) {
  const dates = new Map();
  for (let index = 0; index < days; index++) {
    const day = shiftDay(from, index);
    dates.set(day, { day, received: 0n, reversed: 0n, net: 0n });
  }
  for (const row of rows) {
    const point = dates.get(row.day);
    if (!point) continue;
    for (const field of ["received", "reversed", "net"]) point[field] += BigInt(row[field]);
  }
  return Array.from(dates.values());
}

// Convert only the bounded chart percentage to a number.
export function percentage(part, total) {
  return BigInt(total) > 0n ? Number((BigInt(part) * 10000n) / BigInt(total)) / 100 : 0;
}
