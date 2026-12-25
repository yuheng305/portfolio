// GET /api/cubing-videos — public uploads of Huy's personal YouTube channel ("Huy Nguyễn Quang"),
// newest first, so the Cubing Journey page picks up new videos without a redeploy.
// The channel also has school projects and lectures; the page decides which uploads are cubing.
// Response: { videos: [{ id, title, date, duration, views }] }.
import { fetchJSON, collectPages } from "./_lib/http.js";

const API = "https://www.googleapis.com/youtube/v3";
const CHANNEL_ID = "UCkZOcTwCjFf8ANpktAZ7KJw";
const { YOUTUBE_API_KEY: key } = process.env;

const api = (path, params) => fetchJSON(`${API}/${path}?${new URLSearchParams({ ...params, key })}`);

function isoSeconds(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || "");
  if (!m) return null;
  const [d, h, min, sec] = m.slice(1).map((n) => Number(n) || 0);
  return d * 86400 + h * 3600 + min * 60 + sec;
}

export default async function handler(req, res) {
  if (!key) return res.status(503).json({ error: "YouTube not configured" });
  try {
    // The uploads playlist of a channel is its id with "UC" swapped for "UU".
    const uploads = await collectPages(async (pageToken) => {
      const page = await api("playlistItems", {
        part: "snippet,contentDetails,status",
        playlistId: `UU${CHANNEL_ID.slice(2)}`,
        maxResults: "50",
        ...(pageToken && { pageToken }),
      });
      return {
        items: page.items
          .filter((i) => i.status?.privacyStatus === "public")
          .map((i) => ({ id: i.contentDetails.videoId, title: i.snippet.title, date: i.contentDetails.videoPublishedAt || i.snippet.publishedAt })),
        next: page.nextPageToken,
      };
    }, 10);

    const details = new Map();
    for (let i = 0; i < uploads.length; i += 50) {
      const ids = uploads.slice(i, i + 50).map((u) => u.id);
      const page = await api("videos", { part: "statistics,contentDetails", id: ids.join(",") });
      for (const v of page.items) details.set(v.id, v);
    }

    const videos = uploads
      .filter((u) => details.has(u.id) && new Date(u.date) <= new Date())
      .map((u) => {
        const v = details.get(u.id);
        return { ...u, duration: isoSeconds(v.contentDetails?.duration), views: Number(v.statistics?.viewCount) || 0 };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ videos });
  } catch (err) {
    console.error("[cubing-videos]", err.message);
    res.status(502).json({ error: "videos unavailable" });
  }
}
