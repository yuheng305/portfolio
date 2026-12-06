// POST /api/admin/history — one-off backfill of daily history from the platforms' own analytics
// (TikTok Studio, YouTube Studio, Meta Business Suite), which the public APIs don't expose.
// Body: { days: { "YYYY-MM-DD": { tiktok: { views, followers, engagements }, ... } } }.
// Guarded by ADMIN_SECRET as a bearer token. Never overwrites a platform that already has a
// live snapshot for that day; backfilled entries are tagged source: "analytics".
// Body { rebaseYouTube: true } instead rewrites past live YouTube views as the per-video sum
// (see _lib/youtube.js), for every day whose per-video reading came from the API (not the partial
// views log). Each such reading was taken in the same snapshot as the day's totals. Idempotent.
import { redis, redisConfigured } from "../_lib/redis.js";

const HISTORY_KEY = "social:daily";
const PLATFORMS = ["tiktok", "youtube", "facebook"];
const METRICS = ["views", "followers", "engagements"];

export default async function handler(req, res) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (req.method !== "POST") return res.status(405).end();
  if (!redisConfigured) return res.status(500).json({ error: "Redis not configured" });

  if (req.body?.rebaseYouTube) return res.status(200).json(await rebaseYouTube());

  const days = req.body?.days;
  if (!days || typeof days !== "object") return res.status(400).json({ error: "days missing" });

  const written = [];
  for (const [date, entry] of Object.entries(days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: `bad date ${date}` });
    const current = JSON.parse((await redis("HGET", HISTORY_KEY, date)) || "{}");
    let changed = false;
    for (const name of PLATFORMS) {
      if (!entry[name] || (current[name] && current[name].source !== "analytics")) continue;
      const values = Object.fromEntries(
        METRICS.filter((m) => Number.isFinite(entry[name][m])).map((m) => [m, entry[name][m]])
      );
      current[name] = { ...values, source: "analytics" };
      changed = true;
    }
    if (changed) {
      await redis("HSET", HISTORY_KEY, date, JSON.stringify(current));
      written.push(date);
    }
  }
  res.status(200).json({ written });
}

async function rebaseYouTube() {
  const flat = (await redis("HGETALL", "social:videos")) || [];
  const rebased = [];
  for (let i = 0; i < flat.length; i += 2) {
    const date = flat[i];
    const videos = JSON.parse(flat[i + 1]).youtube;
    if (!videos || videos.source) continue; // the views log covered only some videos
    const current = JSON.parse((await redis("HGET", HISTORY_KEY, date)) || "{}");
    const yt = current.youtube;
    if (!yt || yt.source || yt.basis === "videos" || (yt.at && yt.at !== videos.at)) continue;
    const views = Object.entries(videos).reduce((t, [id, r]) => (id === "at" ? t : t + (Number(r[0]) || 0)), 0);
    current.youtube = { ...yt, views, channelViews: yt.views, basis: "videos" };
    await redis("HSET", HISTORY_KEY, date, JSON.stringify(current));
    rebased.push({ date, channelViews: yt.views, views });
  }
  return { rebased };
}
