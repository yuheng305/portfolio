// GET /api/tiktok/keepalive — called daily by Vercel Cron (see vercel.json).
// Refreshing the access token also rotates the refresh token, so TikTok access never
// lapses even if nobody opens the site for months. The same run saves the day's stats
// snapshot, so the dashboard history has no gaps on days without visitors. It runs at 16:50 UTC
// (23:50 in Vietnam) so each day's entry holds an end-of-day reading, making daily changes
// comparable (a day used to end at whenever the last visitor happened to load the page).
// Vercel sends CRON_SECRET as a bearer token.
import { getAccessToken, tiktokConfigured } from "../_lib/tiktok.js";
import { collectStats, saveSnapshot, logRun } from "../_lib/collect.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();

  const result = {};
  try {
    if (tiktokConfigured) await getAccessToken();
    result.tiktok = tiktokConfigured ? "ok" : "skipped";
  } catch (err) {
    console.error("[tiktok/keepalive]", err.message);
    result.tiktok = "failed";
  }
  try {
    const stats = await collectStats();
    await saveSnapshot(stats);
    result.snapshot = "ok";
    result.platforms = Object.keys(stats.platforms);
  } catch (err) {
    console.error("[keepalive] snapshot:", err.message);
    result.snapshot = "failed";
  }
  await logRun("vercel-cron", result);
  res.status(result.tiktok === "failed" ? 500 : 200).json(result);
}
