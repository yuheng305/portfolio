// YouTube Analytics API (OAuth, read-only) → the two YouTube Partner Program eligibility numbers.
//
// - Qualified Shorts views, last 90 days = sum of daily `engagedViews` with creatorContentType
//   "shorts". Checked 9/12/2026 against Studio → Earn at three "as of" dates: 11,714 vs "11K"
//   (18/11), 21,574 vs "21K" (24/11), 147,674 vs "147K" (3/12).
// - Qualified watch hours, last 365 days ≈ `estimatedMinutesWatched` of long-form
//   (videoOnDemand + liveStream) / 60. Since 16/11/2026 the API counts TV co-views, which YPP
//   does not, so this runs a little high (17.5 h vs Earn "16" on 3/12/2026).
//
// The API lags 2–3 days; windows end at the last day it returns (`asOf`), like Earn's "as of".
// Credentials: client of the "portfolio" GCP project (huydt04), consented by the channel's own
// Google account (giaimaolympictoan@gmail.com); app is "In production", so the refresh token
// does not expire after 7 days. Re-run scripts/yt_oauth_consent.py if it is ever revoked.
import { fetchJSON } from "./http.js";

const {
  YT_OAUTH_CLIENT_ID: clientId,
  YT_OAUTH_CLIENT_SECRET: clientSecret,
  YT_OAUTH_REFRESH_TOKEN: refreshToken,
  YOUTUBE_CHANNEL_ID: channelId,
} = process.env;

export const ytAnalyticsConfigured = Boolean(clientId && clientSecret && refreshToken && channelId);

const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

async function accessToken() {
  const body = await fetchJSON("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  return body.access_token;
}

export async function getYouTubeQualified() {
  const token = await accessToken();
  const now = Date.now();
  const params = new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: iso(now - 370 * DAY),
    endDate: iso(now),
    metrics: "engagedViews,estimatedMinutesWatched",
    dimensions: "day,creatorContentType",
  });
  const { rows = [] } = await fetchJSON(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeoutMs: 10000,
  });
  if (!rows.length) throw new Error("YouTube Analytics returned no rows");

  const asOf = rows.reduce((m, r) => (r[0] > m ? r[0] : m), "");
  const end = Date.parse(asOf);
  const inWindow = (day, days) => Date.parse(day) > end - days * DAY;
  let shortsViews90d = 0;
  let longMinutes365d = 0;
  for (const [day, type, engaged, minutes] of rows) {
    if (type === "shorts" && inWindow(day, 90)) shortsViews90d += engaged;
    if ((type === "videoOnDemand" || type === "liveStream") && inWindow(day, 365)) longMinutes365d += minutes;
  }
  return { shortsViews90d, watchHours365d: Math.round(longMinutes365d / 6) / 10, asOf };
}
