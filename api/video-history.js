// GET /api/video-history — per-video daily readings kept by /api/social-stats (Redis hash
// social:videos). Optional ?ids=tiktok:123,youtube:abc limits the answer to those videos.
// Response: { days: [{ date, tiktok: { <id>: [views, likes, comments, shares] }, ... }] } oldest first.
import { loadVideoHistory } from "./_lib/collect.js";

const PLATFORMS = ["tiktok", "youtube", "facebook"];

function parseIds(raw) {
  if (!raw) return undefined;
  const only = {};
  for (const pair of String(raw).split(",")) {
    const [name, id] = pair.split(":");
    if (PLATFORMS.includes(name) && id) (only[name] ||= new Set()).add(id);
  }
  return only;
}

export default async function handler(req, res) {
  try {
    const days = await loadVideoHistory(parseIds(req.query?.ids));
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(200).json({ days });
  } catch (err) {
    console.error("[video-history]", err.message);
    res.status(500).json({ error: "history unavailable" });
  }
}
