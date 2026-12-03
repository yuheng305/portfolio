import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import Section from "../components/ui/Section";
import useSocialStats from "../hooks/useSocialStats";
import useVideoGroups from "../hooks/useVideoGroups";
import useVideoHistory from "../hooks/useVideoHistory";
import { Card, Tile } from "../components/stats/Card";
import Segmented from "../components/stats/Segmented";
import TrendChart from "../components/stats/TrendChart";
import ShareBar from "../components/stats/ShareBar";
import { findGroup } from "../components/stats/groupVideos";
import { platformByKey, exact, compact, percent, shortDate, vnDateTime, duration, headline, parseDate } from "../components/stats/platforms";
import { PATHS } from "../routes";

const DAY = 86_400_000;
const MODES = [
  { key: "total", label: "Total" },
  { key: "daily", label: "Per day" },
];
const ROWS = [
  { key: "views", label: "Views" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
  { key: "engagements", label: "Engagements" },
];

const vnDay = (t) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
// A day's reading without a timestamp is taken as of the end of that VN day (17:00 UTC).
const endOfVnDay = (date) => Date.parse(date) + 17 * 3600_000;
const previousDay = (date) => new Date(Date.parse(date) - DAY).toISOString().slice(0, 10);

const sumKnown = (values) => (values.some((v) => v !== null && v !== undefined) ? values.reduce((t, v) => t + (v || 0), 0) : null);
const show = (v) => (v === null || v === undefined ? "–" : exact(v));

// Per platform: [{ date, t, views, source }] from the per-video history, oldest first.
function readingsFor(days, item) {
  return days
    .map((day) => {
      const entry = day[item.platform];
      const r = entry?.[item.id];
      return r && { date: day.date, t: Date.parse(entry.at) || endOfVnDay(day.date), views: r[0], source: entry.source };
    })
    .filter(Boolean);
}

// Views at `target` ms, interpolated between the readings either side (publish time counts as 0).
// Null when the readings around it are more than a day away, or it's still in the future.
function viewsAt(readings, published, target) {
  if (target > Date.now()) return null;
  const points = [{ t: published, views: 0 }, ...readings.filter((r) => r.t > published)];
  const after = points.find((p) => p.t >= target);
  const before = [...points].reverse().find((p) => p.t <= target);
  if (!after || !before || after.t - target > DAY || target - before.t > DAY) return null;
  if (after.t === before.t) return after.views;
  return Math.round(before.views + ((after.views - before.views) * (target - before.t)) / (after.t - before.t));
}

function Thumbnail({ items, title }) {
  const sources = ["tiktok", "facebook", "youtube"].map((k) => items.find((it) => it.platform === k)?.thumbnail).filter(Boolean);
  const [index, setIndex] = useState(0);
  if (index >= sources.length) return <div className="aspect-[9/16] w-24 shrink-0 rounded-lg bg-subtle sm:w-28" />;
  return (
    <img
      src={sources[index]}
      alt={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setIndex(index + 1)}
      className="aspect-[9/16] w-24 shrink-0 rounded-lg bg-subtle object-cover sm:w-28"
    />
  );
}

function MetricTable({ group }) {
  const items = group.platforms.map((k) => group.byPlatform[k]);
  const multi = items.length > 1;
  const total = Object.fromEntries(ROWS.map((r) => [r.key, sumKnown(items.map((it) => it[r.key]))]));
  const rate = (it) => (it.views ? percent(it.engagements / it.views) : "–");
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[22rem] text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th className="py-2 pr-3 text-left font-semibold">Metric</th>
            {items.map((it) => (
              <th key={it.platform} className="px-2 py-2 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <FontAwesomeIcon icon={platformByKey[it.platform].icon} style={{ color: platformByKey[it.platform].color }} />
                  {platformByKey[it.platform].label}
                </span>
              </th>
            ))}
            {multi && <th className="py-2 pl-2 text-right font-semibold text-ink">Total</th>}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {ROWS.map((r) => (
            <tr key={r.key} className="border-b border-line/60">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-muted">
                {r.label}
              </th>
              {items.map((it) => (
                <td key={it.platform} className="px-2 py-2 text-right text-body">
                  {show(it[r.key])}
                </td>
              ))}
              {multi && <td className="py-2 pl-2 text-right font-semibold text-ink">{show(total[r.key])}</td>}
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-2 pr-3 text-left font-normal text-muted">
              Engagement rate
            </th>
            {items.map((it) => (
              <td key={it.platform} className="px-2 py-2 text-right text-body">
                {rate(it)}
              </td>
            ))}
            {multi && <td className="py-2 pl-2 text-right font-semibold text-ink">{rate(group)}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function EarlyViews({ group, days }) {
  const marks = [
    { label: "First 24 h", ms: DAY },
    { label: "First 7 days", ms: 7 * DAY },
  ];
  const rows = marks.map((m) => {
    const values = group.platforms.map((k) => {
      const it = group.byPlatform[k];
      const published = parseDate(it.publishedAt || it.date).getTime();
      return viewsAt(readingsFor(days, it), published, published + m.ms);
    });
    return { ...m, values, total: values.every((v) => v !== null) ? values.reduce((t, v) => t + v, 0) : null };
  });
  if (rows.every((r) => r.values.every((v) => v === null))) return null;
  const multi = group.platforms.length > 1;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-ink">Early views</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm tabular-nums">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line/60">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-muted">
                  {r.label}
                </th>
                {group.platforms.map((k, i) => (
                  <td key={k} className="px-2 py-1.5 text-right text-body">
                    <span className="inline-flex items-center gap-1.5">
                      <FontAwesomeIcon icon={platformByKey[k].icon} style={{ color: platformByKey[k].color }} aria-label={platformByKey[k].label} />
                      {r.values[i] === null ? "–" : `≈ ${exact(r.values[i])}`}
                    </span>
                  </td>
                ))}
                {multi && <td className="py-1.5 pl-2 text-right font-semibold text-ink">{r.total === null ? "–" : `≈ ${exact(r.total)}`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-faint">
        Interpolated between daily readings; “–” where the history doesn't reach that far (yet).
      </p>
    </div>
  );
}

// Per-video history shaped like the channel history: [{ date, tiktok: { views, source } }].
// A zero on the day before posting gives "Per day" its first bar, when the history covers posting day.
function chartHistory(group, days) {
  const byDate = new Map();
  const put = (date, key, value) => byDate.set(date, { date, ...byDate.get(date), [key]: value });
  for (const k of group.platforms) {
    const it = group.byPlatform[k];
    const readings = readingsFor(days, it);
    readings.forEach((r) => put(r.date, k, { views: r.views, source: r.source }));
    const posted = vnDay(parseDate(it.publishedAt || it.date).getTime());
    if (readings[0]?.date === posted) put(previousDay(posted), k, { views: 0, source: readings[0].source });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function Growth({ group, days }) {
  const [mode, setMode] = useState("total");
  const history = useMemo(() => (days ? chartHistory(group, days) : []), [group, days]);
  let body;
  if (days === undefined) {
    body = <div className="flex h-40 items-center justify-center rounded-lg bg-subtle text-sm text-muted">Loading history…</div>;
  } else {
    body = (
      <TrendChart
        history={history}
        keys={group.platforms}
        metric="views"
        mode={mode}
        strictSources={false}
        label="Views per platform by day"
        backfillNote="Dashed: last reading of each day from the channel's 15-minute views log, added before per-video tracking began on 3 Dec. Solid: the live counters."
        emptyText={
          days === null
            ? "Per-video history isn't available right now."
            : history.length === 0
            ? "No daily readings for this video yet."
            : "Not enough daily readings for a trend yet: the chart adds one point per day."
        }
      />
    );
  }
  return (
    <Card title="Views over time" actions={<Segmented label="Mode" options={MODES} value={mode} onChange={setMode} />}>
      {body}
      {days && <EarlyViews group={group} days={days} />}
    </Card>
  );
}

export default function VideoDetail() {
  const { groupKey } = useParams();
  const stats = useSocialStats();
  const groups = useVideoGroups(stats);
  const group = findGroup(groups, groupKey);
  const days = useVideoHistory(group?.items);

  const back = (
    <Link to={PATHS.channel} className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
      <FontAwesomeIcon icon={faArrowLeft} /> Channel stats
    </Link>
  );

  if (!stats || !group) {
    return (
      <Section title="Video stats">
        {back}
        <p className="text-muted">{stats ? "This video isn't in the live data." : "Loading live numbers…"}</p>
      </Section>
    );
  }

  const title = headline(group.title) || "(untitled)";
  const length = group.items.find((it) => it.duration)?.duration;
  const multi = group.platforms.length > 1;

  return (
    <Section title={title}>
      {back}

      <div className="flex gap-4">
        <Thumbnail items={group.items} title={title} />
        <div className="min-w-0 space-y-2 text-sm">
          <p className="text-muted">
            {length ? `${duration(length)} · ` : ""}
            {multi ? `on ${group.platforms.length} platforms` : `${platformByKey[group.platforms[0]].label} only`}
          </p>
          <ul className="space-y-1.5">
            {group.platforms.map((k) => {
              const it = group.byPlatform[k];
              const p = platformByKey[k];
              return (
                <li key={k} className="flex flex-wrap items-center gap-x-2">
                  <FontAwesomeIcon icon={p.icon} style={{ color: p.color }} aria-hidden="true" />
                  <span className="text-body">{vnDateTime(it.publishedAt || it.date)}</span>
                  {it.url && (
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                      Open on {p.label}
                      <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-faint">Posting times in Vietnam time.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Views" value={compact(group.views)} hint={exact(group.views)} />
        <Tile label="Engagements" value={exact(group.engagements)} />
        <Tile label="Engagement rate" value={group.views ? percent(group.engagements / group.views) : "–"} />
        <Tile label="Posted" value={shortDate(group.date)} hint={vnDateTime(group.date)} />
      </div>

      <Card title="By platform">
        <MetricTable group={group} />
        <p className="text-xs text-faint">
          Engagements as each platform counts them on the main page: TikTok likes + comments + shares, YouTube and
          Facebook likes + comments. YouTube has no public share count.
        </p>
        {multi && <ShareBar label="Share of views" platforms={group.byPlatform} metric="views" />}
      </Card>

      <Growth group={group} days={days} />
    </Section>
  );
}
