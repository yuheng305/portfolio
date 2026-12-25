import { useEffect, useMemo, useRef, useState } from "react";
import { platformByKey, compact, exact, shortDate } from "./platforms";
import { bucketPoints, periodLabel, periodTitle } from "./buckets";

const HEIGHT = 240;
const M = { top: 12, right: 76, bottom: 28, left: 44 };

function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

// "Nice" ticks covering [lo, hi] (lo <= 0 <= hi): 1, 2, 2.5 or 5 × 10^k steps.
function niceTicks(lo, hi, count = 4) {
  const span = hi - lo || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const ticks = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) ticks.push(v);
  return ticks;
}

// One line per platform over the daily snapshots. `mode` "total" plots the running total,
// "daily" plots the change since the previous snapshot.
const SOURCE_LABEL = { analytics: "analytics", log: "views log" };
// Vietnam clock time of a reading, e.g. "15:40".
const vnTime = (iso) =>
  new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
// A day whose last reading came before 23:00 (Vietnam) is still counting: today, mostly.
const partialDay = (iso) => Boolean(iso) && Number(vnTime(iso).slice(0, 2)) < 23;
const median = (vs) => {
  if (!vs.length) return null;
  const a = [...vs].sort((p, q) => p - q);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
// A point counts toward the median only when its day/period is complete: today's running count
// (last reading before 23:00) or a period still under way would drag the median down.
// Only the latest day can still be counting; an older day whose last reading came before 23:00
// is just a day the tracker read early, not an unfinished one.
const complete = (p, bucket, lastDate) =>
  bucket === "day" ? !(p.date === lastDate && partialDay(p.at)) : !p.ongoing && !(p.days < p.totalDays);
// "+35% vs median" / "−20% vs median" / "≈ median" for the readout.
function vsMedian(v, m) {
  if (m === null || m === undefined || m <= 0) return null;
  const r = v / m - 1;
  if (Math.abs(r) < 0.05) return "≈ median";
  return `${r > 0 ? "▲ +" : "▼ −"}${Math.round(Math.abs(r) * 100)}% vs median`;
}
const CHANNEL_NOTE = (
  <>
    Dashed: daily figures from each platform's own analytics (TikTok Studio, YouTube Studio, Meta Business Suite), added
    before live tracking began on 24 Nov. Solid: the live counters. YouTube views are the sum of each video's counter
    from 3 Dec (the channel-wide counter updates only in batches and ran 6–13K behind); before that, the channel
    counter.
  </>
);

// Days whose entry carries a `source` (analytics, log) are backfilled and drawn dashed.
// `strictSources`: a daily change needs both days from the same source (analytics and the live
// counters count differently); per-video logs read the same counter, so the video page turns it off.
export default function TrendChart({
  history,
  keys,
  metric,
  mode,
  backfillNote = CHANNEL_NOTE,
  emptyText,
  label = "Daily trend by platform",
  strictSources = true,
  bucket = "day",
}) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [hover, setHover] = useState(null);

  const series = useMemo(() => {
    return keys
      .map((key) => {
        const points = [];
        history.forEach((day, i) => {
          const v = day[key]?.[metric];
          if (v === undefined) return;
          const source = day[key].source;
          const backfill = Boolean(source);
          if (mode === "daily") {
            // A daily change needs the previous calendar day from the same source:
            // analytics and the live counters count slightly differently.
            const prev = history[i - 1];
            const p = prev?.[key];
            const consecutive = prev && Date.parse(day.date) - Date.parse(prev.date) === 86_400_000;
            if (!consecutive || p?.[metric] === undefined || (strictSources && Boolean(p.source) !== backfill)) return;
            // YouTube views switched from the channel counter to the per-video sum (basis "videos"):
            // on the switch day, compare like with like so the gap between the two isn't counted as views.
            let change = v - p[metric];
            if (metric === "views" && (day[key].basis || null) !== (p.basis || null)) {
              if (day[key].channelViews === undefined || p.basis) return;
              change = day[key].channelViews - p[metric];
            }
            points.push({ date: day.date, value: change, backfill, source, at: day[key].at });
          } else points.push({ date: day.date, value: v, backfill, source });
        });
        const lastDate = history.length ? history[history.length - 1].date : null;
        return { key, points: bucketPoints(points, bucket, mode, lastDate) };
      })
      .filter((s) => s.points.length > 0);
  }, [history, keys, metric, mode, strictSources, bucket]);
  const fmtAxis = (d) => periodLabel(d, bucket, shortDate);
  const fmtTitle = (d) => periodTitle(d, bucket, shortDate);
  const unit = { day: "day", week: "week", month: "month", quarter: "quarter" }[bucket];

  const dates = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort(), [series]);

  // Per-day (or per-period) medians over the shown range, so a day can be read against a typical day.
  const lastDay = history.length ? history[history.length - 1].date : null;
  const medians = useMemo(() => {
    if (mode !== "daily") return null;
    const per = Object.fromEntries(series.map((s) => [s.key, median(s.points.filter((p) => complete(p, bucket, lastDay)).map((p) => p.value))]));
    // All platforms: median of the daily totals, over days where every line has a complete value.
    const totals = dates
      .map((d) => series.map((s) => s.points.find((p) => p.date === d)))
      .filter((ps) => ps.every((p) => p && complete(p, bucket, lastDay)))
      .map((ps) => ps.reduce((t, p) => t + p.value, 0));
    return { per, all: median(totals) };
  }, [series, dates, mode, bucket, lastDay]);

  if (dates.length < 2 && bucket !== "day" && dates.length === 1) {
    // One period so far: show its numbers instead of a one-point line.
    const d = dates[0];
    return (
      <div ref={boxRef} className="rounded-lg bg-subtle px-6 py-5 text-sm">
        <p className="mb-2 text-muted">
          {fmtTitle(d)} · only one {unit} of history so far, the trend shows from the second {unit}.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {series.map((s) => {
            const p = s.points[0];
            return (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3" style={{ background: platformByKey[s.key].color }} />
                <span className="text-muted">{platformByKey[s.key].label}</span>
                <span className="font-semibold tabular-nums text-ink">
                  {(mode === "daily" && p.value > 0 ? "+" : "") + exact(p.value)}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    );
  }
  if (dates.length < 2) {
    return (
      <div ref={boxRef} className="flex h-40 items-center justify-center rounded-lg bg-subtle px-6 text-center text-sm text-muted">
        {emptyText ||
          (history.length === 0
          ? "No daily history yet."
          : `Daily history started on ${shortDate(history[0].date)}. The chart adds one point per day, so the trend shows from the ${
              mode === "daily" ? "third" : "second"
            } day.`)}
      </div>
    );
  }

  const innerW = Math.max(width - M.left - M.right, 10);
  const innerH = HEIGHT - M.top - M.bottom;
  const values = series.flatMap((s) => s.points.map((p) => p.value));
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  // Time scale, so a missing day leaves a real gap instead of squeezing the axis.
  const t0 = Date.parse(dates[0]);
  const span = Date.parse(dates[dates.length - 1]) - t0;
  const x = (date) => M.left + ((Date.parse(date) - t0) / span) * innerW;
  const y = (v) => M.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;

  // Scrubbing works the same with a mouse, a finger or a pen: the nearest day follows the pointer.
  // On touch, the overlay claims only horizontal drags (touch-action: pan-y), so a vertical swipe
  // still scrolls the page; a tap picks a day and the choice stays until the next touch.
  const pick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left + M.left; // the overlay starts at M.left
    const nearest = dates.reduce((best, d) => (Math.abs(x(d) - px) < Math.abs(x(best) - px) ? d : best), dates[0]);
    setHover(nearest);
  };
  const onDown = (e) => {
    if (e.pointerType !== "mouse") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Capture only keeps a drag going outside the plot; picking works without it.
      }
    }
    pick(e);
  };
  const onMove = (e) => {
    // A finger only scrubs while down; a mouse previews on hover.
    if (e.pointerType === "mouse" || e.buttons || e.currentTarget.hasPointerCapture?.(e.pointerId)) pick(e);
  };
  const onLeave = (e) => {
    if (e.pointerType === "mouse") setHover(null);
  };
  const onKey = (e) => {
    const i = dates.indexOf(hoverDate || dates[dates.length - 1]);
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: dates.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setHover(dates[Math.min(Math.max(next, 0), dates.length - 1)]);
  };

  // Direct labels at the line ends, nudged apart so they never overlap.
  const ends = series
    .map((s) => ({ key: s.key, y: y(s.points[s.points.length - 1].value) }))
    .sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => {
    if (i > 0 && e.y - ends[i - 1].y < 14) e.y = ends[i - 1].y + 14;
  });
  // Lines ending near zero would push labels below the plot onto the date axis: shift them back up.
  const overflow = ends.length ? ends[ends.length - 1].y - (M.top + innerH - 4) : 0;
  if (overflow > 0) ends.forEach((e) => (e.y -= overflow));

  const xLabelEvery = Math.ceil(dates.length / Math.max(Math.floor(innerW / 70), 1));

  // Hover stores only the date; its position follows the current scale (metric/mode changes).
  const hoverDate = hover && dates.includes(hover) ? hover : null;
  const hoverX = hoverDate && x(hoverDate);
  // The readout above the chart always shows a day: the one picked, else the latest.
  const shownDate = hoverDate || dates[dates.length - 1];

  const hasBackfill = series.some((s) => s.points.some((p) => p.backfill));

  return (
    <div ref={boxRef} className="relative">
      {/* Readout: a fixed grid (one row per platform + All, every row always present, no wrapping),
          so its height never changes while the pointer moves and the chart below stays put. */}
      <div className="mb-2 text-xs" aria-live="polite">
        <p className="h-5 truncate text-muted">
          {fmtTitle(shownDate)}
          {!hoverDate && " · latest"}
          {(() => {
            // "so far" belongs to the day, not to one platform: show it once, in the title line.
            const p = series.map((s) => s.points.find((pt) => pt.date === shownDate)).find(Boolean);
            if (!p) return null;
            if (bucket === "day" && mode === "daily" && p.date === lastDay && partialDay(p.at)) return ` · so far, to ${vnTime(p.at)}`;
            if (bucket !== "day" && p.ongoing) return ` · so far, to ${shortDate(p.lastDay)}`;
            if (bucket !== "day" && mode === "daily" && p.days < p.totalDays) return ` · ${p.days} of ${p.totalDays} days`;
            return null;
          })()}
          {medians && <span className="text-faint"> · vs the median {unit}</span>}
        </p>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {[...series.map((s) => s.key), ...(series.length > 1 ? ["all"] : [])].map((key) => {
            let value;
            let src;
            let med;
            if (key === "all") {
              const vals = series.map((s) => s.points.find((pt) => pt.date === shownDate)?.value);
              value = vals.some((v) => v === undefined) ? undefined : vals.reduce((t, v) => t + v, 0);
              med = medians?.all;
            } else {
              const p = series.find((s) => s.key === key).points.find((pt) => pt.date === shownDate);
              value = p?.value;
              src = p?.source;
              med = medians?.per[key];
            }
            const cmp = value !== undefined && med !== null && med !== undefined ? vsMedian(value, med) : null;
            return (
              <div key={key} className="flex h-5 items-center gap-1.5 overflow-hidden whitespace-nowrap">
                {key === "all" ? (
                  <span className="inline-block w-3" />
                ) : (
                  <span className="inline-block h-0.5 w-3 shrink-0" style={{ background: platformByKey[key].color }} />
                )}
                <span className="w-16 shrink-0 text-muted">{key === "all" ? "All" : platformByKey[key].label}</span>
                <span className="w-16 shrink-0 text-right font-semibold tabular-nums text-ink">
                  {value === undefined ? "–" : (mode === "daily" && value > 0 ? "+" : "") + exact(value)}
                </span>
                {medians && (
                  <>
                    <span className="w-14 shrink-0 text-right tabular-nums text-muted">{cmp ? cmp.replace(" vs median", "") : ""}</span>
                  </>
                )}
                {src && <span className="truncate text-faint">{SOURCE_LABEL[src] || src}</span>}
              </div>
            );
          })}
        </div>
      </div>
      <svg width={width} height={HEIGHT} role="img" aria-label={label} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + innerW} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth="1" />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-faint text-[11px]">
              {compact(t)}
            </text>
          </g>
        ))}
        {dates.map((d, i) =>
          (i % xLabelEvery === 0 && dates.length - 1 - i > xLabelEvery / 2) || i === dates.length - 1 ? (
            <text key={d} x={x(d)} y={HEIGHT - 8} textAnchor="middle" className="fill-faint text-[11px]">
              {fmtAxis(d)}
            </text>
          ) : null
        )}
        {medians &&
          series.map((s) =>
            medians.per[s.key] === null ? null : (
              <line
                key={`m-${s.key}`}
                x1={M.left}
                x2={M.left + innerW}
                y1={y(medians.per[s.key])}
                y2={y(medians.per[s.key])}
                stroke={platformByKey[s.key].color}
                strokeOpacity="0.55"
                strokeWidth="1.5"
                strokeDasharray="1 4"
                strokeLinecap="round"
              />
            )
          )}
        {series.map((s) => {
          const toPoints = (pts) => pts.map((p) => `${x(p.date)},${y(p.value)}`).join(" ");
          const live = s.points.filter((p) => !p.backfill);
          return (
            <g key={s.key} stroke={platformByKey[s.key].color} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
              {/* Backfilled days (and the join to the first live day) are dashed. */}
              {s.points.some((p) => p.backfill) && <polyline strokeDasharray="4 4" points={toPoints(s.points)} />}
              {live.length > 1 && <polyline points={toPoints(live)} />}
            </g>
          );
        })}
        {ends.map((e) => (
          <text key={e.key} x={M.left + innerW + 8} y={e.y} dy="0.32em" className="fill-body text-[11px] font-semibold">
            {platformByKey[e.key].label}
          </text>
        ))}
        {hoverDate && (
          <g>
            <line x1={hoverX} x2={hoverX} y1={M.top} y2={M.top + innerH} className="stroke-faint" strokeWidth="1" />
            {series.map((s) => {
              const p = s.points.find((pt) => pt.date === hoverDate);
              return p ? (
                <circle key={s.key} cx={hoverX} cy={y(p.value)} r="4" fill={platformByKey[s.key].color} className="stroke-card" strokeWidth="2" />
              ) : null;
            })}
          </g>
        )}
        <rect
          x={M.left}
          y={M.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          style={{ touchAction: "pan-y", cursor: "crosshair" }}
          tabIndex={0}
          aria-label={`Pick a ${unit}: drag across the chart, or use the arrow keys`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onKeyDown={onKey}
        />
      </svg>
      {medians && (
        <div className="mt-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="text-muted">Median per {unit}</span>
            {[...series.map((s) => s.key), ...(series.length > 1 ? ["all"] : [])].map((key) => {
              const med = key === "all" ? medians.all : medians.per[key];
              if (med === null || med === undefined) return null;
              return (
                <span key={key} className="flex items-center gap-1.5">
                  {key !== "all" && (
                    <span className="inline-block w-3 border-t-2 border-dotted" style={{ borderColor: platformByKey[key].color }} />
                  )}
                  <span className="text-muted">{key === "all" ? "All" : platformByKey[key].label}</span>
                  <span className="font-semibold tabular-nums text-ink">{(med > 0 ? "+" : "") + exact(Math.round(med))}</span>
                </span>
              );
            })}
          </div>
          <p className="mt-1 text-faint">
            Dotted lines mark each platform's median {unit} over the range shown; ▲/▼ above compares the picked {unit} with it. A {unit} still in progress is left out.
          </p>
        </div>
      )}
      {hasBackfill && backfillNote && <p className="mt-2 text-xs text-faint">{backfillNote}</p>}
    </div>
  );
}
