import { useMemo, useState } from "react";
import Section from "../components/ui/Section";
import useSocialStats from "../hooks/useSocialStats";
import useVideoGroups from "../hooks/useVideoGroups";
import PlatformFilter from "../components/stats/PlatformFilter";
import Segmented from "../components/stats/Segmented";
import TrendChart from "../components/stats/TrendChart";
import { BUCKETS } from "../components/stats/buckets";
import ShareBar from "../components/stats/ShareBar";
import VideoTable from "../components/stats/VideoTable";
import Monetization from "../components/stats/Monetization";
import NotableFollowers from "../components/stats/NotableFollowers";
import { PLATFORMS, METRICS, compact, exact, percent } from "../components/stats/platforms";
import { Card, Tile } from "../components/stats/Card";

const RANGES = [
  { key: "7", label: "7d" },
  { key: "30", label: "30d" },
  { key: "90", label: "90d" },
  { key: "all", label: "All" },
];

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });

export default function ChannelStats() {
  const stats = useSocialStats();
  const [filter, setFilter] = useState("all");
  const [metric, setMetric] = useState("views");
  const [mode, setMode] = useState("total");
  const [range, setRange] = useState("30");
  const [bucket, setBucket] = useState("day");
  const modes = [
    { key: "total", label: "Total" },
    { key: "daily", label: BUCKETS.find((b) => b.key === bucket).per },
  ];

  const groups = useVideoGroups(stats);
  const available = useMemo(() => PLATFORMS.filter((p) => stats?.platforms[p.key]).map((p) => p.key), [stats]);
  const keys = filter === "all" ? available : [filter];

  const history = useMemo(() => {
    const all = [...(stats?.history || [])].sort((a, b) => a.date.localeCompare(b.date));
    // Weeks, months and quarters use the whole history: a 7- or 30-day window would cut periods short.
    if (range === "all" || bucket !== "day" || all.length === 0) return all;
    // Keep one extra day before the window so "Per day" has a baseline for the first day.
    const last = Date.parse(all[all.length - 1].date);
    const from = last - (Number(range) - (mode === "daily" ? 0 : 1)) * 86_400_000;
    return all.filter((d) => Date.parse(d.date) >= from);
  }, [stats, range, mode, bucket]);

  if (!stats) {
    return (
      <Section title="Channel stats">
        <p className="text-muted">Loading live numbers…</p>
      </Section>
    );
  }

  const selected = keys.map((k) => stats.platforms[k]);
  const sum = (m) => selected.reduce((t, p) => t + (p[m] || 0), 0);
  const views = sum("views");
  const engagements = sum("engagements");
  const groupOf = new Map(groups.flatMap((g) => g.items.map((it) => [`${it.platform}-${it.id}`, g.key])));
  const videos =
    filter === "all"
      ? groups.map((g) => ({ ...g, sortDate: g.date }))
      : (stats.platforms[filter].items || []).map((v) => ({
          ...v,
          platform: filter,
          groupKey: groupOf.get(`${filter}-${v.id}`),
          sortDate: v.publishedAt || v.date,
        }));

  return (
    <Section title="Channel stats">
      <p className="-mt-2 text-body">
        Live numbers for <span className="font-semibold">Giải Mã Toán Olympic</span>, animated math olympiad solutions on
        TikTok, YouTube and Facebook.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PlatformFilter value={filter} onChange={setFilter} available={available} />
        <p className="text-xs text-faint">Live · updated {time.format(new Date(stats.updatedAt))}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Views" value={compact(views)} hint={exact(views)} />
        <Tile label="Followers" value={exact(sum("followers"))} />
        <Tile label="Likes, comments & shares" value={exact(engagements)} />
        <Tile label="Engagement rate" value={views ? percent(engagements / views) : "–"} hint={`${exact(sum("videos"))} videos`} />
      </div>

      <Card
        title="Growth"
        actions={
          <>
            <Segmented label="Metric" options={METRICS} value={metric} onChange={setMetric} />
            <Segmented label="Mode" options={modes} value={mode} onChange={setMode} />
            <Segmented label="Group by" options={BUCKETS} value={bucket} onChange={setBucket} />
            {bucket === "day" && <Segmented label="Range" options={RANGES} value={range} onChange={setRange} />}
          </>
        }
      >
        <TrendChart history={history} keys={keys} metric={metric} mode={mode} bucket={bucket} />
      </Card>

      {filter === "all" && available.length > 1 && (
        <Card title="Platform split">
          <div className="grid gap-5 sm:grid-cols-3">
            {METRICS.map((m) => (
              <ShareBar key={m.key} label={m.label} platforms={stats.platforms} metric={m.key} />
            ))}
          </div>
        </Card>
      )}

      <Card title="Monetization progress">
        <Monetization platforms={stats.platforms} filter={filter} />
      </Card>

      <Card title="Videos">
        <VideoTable rows={videos} grouped={filter === "all"} showPlatform={false} />
        <p className="text-xs text-faint">
          {filter === "all"
            ? "One row per video: the same upload on TikTok, YouTube and Facebook is counted together."
            : "One row per upload on this platform."}{" "}
          Open a video for its numbers on every platform.
        </p>
      </Card>

      <NotableFollowers />
    </Section>
  );
}
