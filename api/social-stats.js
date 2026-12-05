// GET /api/social-stats — live followers / views / engagements for the
// "Giải Mã Toán Olympic" channels, plus per-video items and the daily history.
// All credentials come from environment variables. Responses are cached at Vercel's edge
// for CACHE_SECONDS, so the platforms are queried at most once per window.
// ?src=<name> marks a scheduled backup call (GitHub Actions) in the run log; ?runs=1 adds that log
// to the response. Neither needs a secret: every call already saves a snapshot.
import { collectStats, saveSnapshot, loadHistory, logRun, loadRuns } from "./_lib/collect.js";

const CACHE_SECONDS = 120;

export default async function handler(req, res) {
  const stats = await collectStats();

  let history = [];
  try {
    await saveSnapshot(stats);
    history = await loadHistory();
    const src = typeof req.query?.src === "string" && /^[a-z0-9-]{1,24}$/.test(req.query.src) ? req.query.src : null;
    if (src) await logRun(src, { snapshot: "ok", platforms: Object.keys(stats.platforms) });
  } catch (err) {
    console.error("[social-stats] history:", err.message);
  }

  res.setHeader("Cache-Control", `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`);
  const runs = req.query?.runs ? await loadRuns().catch(() => []) : undefined;
  res.status(200).json({ ...stats, history, ...(runs && { runs }) });
}
