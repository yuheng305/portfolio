// Group daily chart points into weeks (Mon–Sun), months or quarters. Dates are "YYYY-MM-DD"
// calendar days in Vietnam time, handled as UTC midnights so no clock shift sneaks in.
export const BUCKETS = [
  { key: "day", label: "Day", per: "Per day" },
  { key: "week", label: "Week", per: "Per week" },
  { key: "month", label: "Month", per: "Per month" },
  { key: "quarter", label: "Quarter", per: "Per quarter" },
];

const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// First day of the period that `date` falls in.
export function periodStart(date, bucket) {
  const d = new Date(`${date}T00:00:00Z`);
  if (bucket === "week") return iso(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);
  if (bucket === "month") return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  if (bucket === "quarter") return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (d.getUTCMonth() % 3), 1));
  return date;
}

// Last day of the period starting at `start`.
export function periodEnd(start, bucket) {
  const d = new Date(`${start}T00:00:00Z`);
  if (bucket === "week") return iso(d.getTime() + 6 * DAY);
  const months = bucket === "quarter" ? 3 : 1;
  if (bucket === "month" || bucket === "quarter") return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1) - DAY);
  return start;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Axis label for a period start.
export function periodLabel(start, bucket, shortDate) {
  const d = new Date(`${start}T00:00:00Z`);
  if (bucket === "month") return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (bucket === "quarter") return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;
  return shortDate(start);
}
// Readout label: weeks name their span.
export function periodTitle(start, bucket, shortDate) {
  if (bucket === "week") return `${shortDate(start)} – ${shortDate(periodEnd(start, "week"))}`;
  return periodLabel(start, bucket, shortDate);
}

// points: [{date, value, backfill, source, at}] per day, already "total" or "daily change".
// Total: the period's last reading. Per period: the sum of its daily changes, with how many
// days of the period had a change (a gap or a source switch leaves a day out).
export function bucketPoints(points, bucket, mode, lastDate) {
  if (bucket === "day") return points;
  const groups = new Map();
  points.forEach((p) => {
    const k = periodStart(p.date, bucket);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });
  return [...groups.entries()].map(([start, pts]) => {
    const end = periodEnd(start, bucket);
    const last = pts[pts.length - 1];
    const ongoing = lastDate && end > lastDate;
    const totalDays = Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
    const sources = new Set(pts.map((p) => p.source || null));
    return {
      date: start,
      value: mode === "daily" ? pts.reduce((t, p) => t + p.value, 0) : last.value,
      backfill: pts.some((p) => p.backfill),
      source: sources.size === 1 ? [...sources][0] || undefined : undefined,
      at: last.at,
      days: pts.length,
      totalDays,
      ongoing,
      lastDay: last.date,
    };
  });
}
