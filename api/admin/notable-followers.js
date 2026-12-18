// /api/admin/notable-followers — the admin's private list of notable people who follow the channel.
// GET returns it, POST { entries: [...], meta?: {...} } replaces it. Both need ADMIN_SECRET as a
// bearer token: the list names real people, so it lives only in Redis and never in the bundle.
import { timingSafeEqual } from "node:crypto";
import { redis, redisConfigured } from "../_lib/redis.js";

const KEY = "giaima:notable_followers";

function authorized(header) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || typeof header !== "string") return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!authorized(req.headers.authorization)) return res.status(401).end();
  if (!redisConfigured) return res.status(500).json({ error: "Redis not configured" });

  if (req.method === "GET") {
    const raw = await redis("GET", KEY);
    return res.status(200).json(raw ? JSON.parse(raw) : { entries: [], meta: null });
  }
  if (req.method === "POST") {
    const entries = req.body?.entries;
    if (!Array.isArray(entries) || entries.some((e) => !e || typeof e.name !== "string")) {
      return res.status(400).json({ error: "entries must be an array of { name, ... }" });
    }
    const value = { entries, meta: { ...(req.body.meta || {}), updatedAt: new Date().toISOString() } };
    await redis("SET", KEY, JSON.stringify(value));
    return res.status(200).json({ saved: entries.length });
  }
  return res.status(405).end();
}
