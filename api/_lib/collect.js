// Loads every configured platform in parallel and keeps one snapshot per day in Redis,
// so the dashboard can chart growth over time (the platform APIs only give current totals).
import { getYouTubeStats, youtubeConfigured } from "./youtube.js";
import { getTikTokStats, tiktokConfigured } from "./tiktok.js";
import { getFacebookStats, facebookConfigured } from "./facebook.js";
import { redis, redisConfigured } from "./redis.js";
import { getYouTubeQualified, ytAnalyticsConfigured } from "./ytAnalytics.js";

const PLATFORMS = [
  { name: "tiktok", configured: tiktokConfigured, load: getTikTokStats },
  { name: "youtube", configured: youtubeConfigured, load: getYouTubeStats },
  { name: "facebook", configured: facebookConfigured, load: getFacebookStats },
];

const METRICS = ["followers", "views", "engagements", "videos"];
const HISTORY_KEY = "social:daily";
// Per-video readings, one field per VN day: { tiktok: { <id>: [views, likes, comments, shares] }, ... }.
// Null marks a count the platform doesn't give. Each platform also carries `at` (ISO time of the
// reading, so growth can be interpolated) and, when backfilled, source: "log".
export const VIDEO_HISTORY_KEY = "social:videos";
// Last 60 scheduled snapshot runs (Vercel cron, GitHub Actions backup), newest first, so a missed
// end-of-day reading can be traced: Vercel's Hobby plan keeps only about an hour of logs.
const RUNS_KEY = "social:runs";

// Days are counted in Vietnam time, where the channels post.
const vnDate = (d = new Date()) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

export async function collectStats() {
  const active = PLATFORMS.filter((p) => p.configured);
  const results = await Promise.allSettled(active.map((p) => p.load()));

  const platforms = {};
  results.forEach((result, i) => {
    const { name } = active[i];
    if (result.status === "fulfilled") {
      platforms[name] = result.value;
    } else {
      // Details stay in the server log; the client only learns the platform is unavailable.
      console.error(`[social-stats] ${name}:`, result.reason?.message || result.reason);
    }
  });

  // YPP eligibility numbers from the Analytics API ride along on the YouTube entry; a failure
  // only drops them (the dashboard then falls back to the last values read from Studio).
  if (platforms.youtube && ytAnalyticsConfigured) {
    try {
      platforms.youtube.qualified = await getYouTubeQualified();
    } catch (err) {
      console.error("[social-stats] youtube qualified:", err.message);
    }
  }

  const values = Object.values(platforms);
  const totals = Object.fromEntries(METRICS.map((m) => [m, values.reduce((t, p) => t + (p[m] || 0), 0)]));
  return { updatedAt: new Date().toISOString(), platforms, totals };
}

// Overwrites today's entry with the latest totals; a day keeps its last reading.
// Partial results (a platform failed) only update the platforms that loaded.
export async function saveSnapshot({ platforms, updatedAt }) {
  if (!redisConfigured || Object.keys(platforms).length === 0) return;
  const day = vnDate();
  const [previous, previousVideos] = await Promise.all([
    redis("HGET", HISTORY_KEY, day),
    redis("HGET", VIDEO_HISTORY_KEY, day),
  ]);
  const today = JSON.parse(previous || "{}");
  const videos = JSON.parse(previousVideos || "{}");
  for (const [name, p] of Object.entries(platforms)) {
    // `at` = when the reading was taken, so the chart can tell a day that ended early.
    today[name] = { ...Object.fromEntries(METRICS.map((m) => [m, p[m] || 0])), at: updatedAt };
    // YouTube views are a per-video sum from 3 Dec 2026; the lagging channel counter rides along.
    if (p.channelViews !== undefined) Object.assign(today[name], { channelViews: p.channelViews, basis: "videos" });
    if (p.qualified) today[name].qualified = p.qualified;
    // Facebook views include photo/status posts once post insights are readable.
    if (p.postViewsAvailable) Object.assign(today[name], { videoViews: p.videoViews, postViews: p.postViews, basis: "videos+posts" });
    videos[name] = {
      ...Object.fromEntries((p.items || []).map((v) => [v.id, [v.views, v.likes ?? null, v.comments ?? null, v.shares ?? null]])),
      at: updatedAt,
    };
  }
  await Promise.all([
    redis("HSET", HISTORY_KEY, day, JSON.stringify(today)),
    redis("HSET", VIDEO_HISTORY_KEY, day, JSON.stringify(videos)),
  ]);
}

// [{ date: "2026-11-24", tiktok: {...}, youtube: {...}, facebook: {...} }, ...] oldest first.
export async function loadHistory() {
  if (!redisConfigured) return [];
  const flat = (await redis("HGETALL", HISTORY_KEY)) || [];
  const days = [];
  for (let i = 0; i < flat.length; i += 2) days.push({ date: flat[i], ...JSON.parse(flat[i + 1]) });
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

// [{ date, tiktok: { <id>: [...] }, ... }] oldest first. `only` ({ tiktok: Set(ids), ... }) keeps
// just those videos, so a detail page needn't download every video's history.
export async function loadVideoHistory(only) {
  if (!redisConfigured) return [];
  const flat = (await redis("HGETALL", VIDEO_HISTORY_KEY)) || [];
  const days = [];
  for (let i = 0; i < flat.length; i += 2) {
    const entry = JSON.parse(flat[i + 1]);
    if (only) {
      for (const [name, videos] of Object.entries(entry)) {
        const kept = Object.entries(videos).filter(([id]) => only[name]?.has(id));
        const meta = Object.entries(videos).filter(([id]) => id === "at" || id === "source");
        if (kept.length) entry[name] = Object.fromEntries([...kept, ...meta]);
        else delete entry[name];
      }
    }
    if (!only || Object.keys(entry).length > 0) days.push({ date: flat[i], ...entry });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

// Records one scheduled run: { src, at, ...result }. Never throws: logging must not fail the run.
export async function logRun(src, result) {
  if (!redisConfigured) return;
  try {
    await redis("LPUSH", RUNS_KEY, JSON.stringify({ src, at: new Date().toISOString(), ...result }));
    await redis("LTRIM", RUNS_KEY, 0, 59);
  } catch (err) {
    console.error("[runs]", err.message);
  }
}

export async function loadRuns(n = 20) {
  if (!redisConfigured) return [];
  return ((await redis("LRANGE", RUNS_KEY, 0, n - 1)) || []).map((r) => JSON.parse(r));
}
