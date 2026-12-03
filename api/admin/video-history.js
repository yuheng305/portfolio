// POST /api/admin/video-history — backfill per-video views for days before live per-video
// tracking began (from the 15-minute views log kept next to the channel's videos).
// Body: { days: { "YYYY-MM-DD": { tiktok: { <id>: views | [views, likes, comments, shares], at?: ISO }, ... } } }.
// Guarded by ADMIN_SECRET as a bearer token. Never overwrites a platform written live for that
// day; backfilled platforms are tagged source: "log" (a later backfill may replace them).
import { redis, redisConfigured } from "../_lib/redis.js";
import { VIDEO_HISTORY_KEY } from "../_lib/collect.js";

const PLATFORMS = ["tiktok", "youtube", "facebook"];
const count = (n) => (Number.isFinite(n) ? n : null);

export default async function handler(req, res) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (req.method !== "POST") return res.status(405).end();
  if (!redisConfigured) return res.status(500).json({ error: "Redis not configured" });

  const days = req.body?.days;
  if (!days || typeof days !== "object") return res.status(400).json({ error: "days missing" });

  const written = [];
  const skipped = [];
  for (const [date, entry] of Object.entries(days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: `bad date ${date}` });
    const current = JSON.parse((await redis("HGET", VIDEO_HISTORY_KEY, date)) || "{}");
    let changed = false;
    for (const name of PLATFORMS) {
      if (!entry[name]) continue;
      if (current[name] && current[name].source !== "log") {
        skipped.push(`${date}/${name}`);
        continue;
      }
      const videos = {};
      const { at, ...readings } = entry[name];
      for (const [id, value] of Object.entries(readings)) {
        const [views, likes, comments, shares] = Array.isArray(value) ? value : [value];
        if (Number.isFinite(views)) videos[id] = [views, count(likes), count(comments), count(shares)];
      }
      current[name] = { ...videos, ...(typeof at === "string" && !Number.isNaN(Date.parse(at)) && { at }), source: "log" };
      changed = true;
    }
    if (changed) {
      await redis("HSET", VIDEO_HISTORY_KEY, date, JSON.stringify(current));
      written.push(date);
    }
  }
  res.status(200).json({ written, skipped });
}
