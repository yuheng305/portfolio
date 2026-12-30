// Facebook Graph API with a Page access token (pages_read_engagement only).
// Reads live node fields rather than Page Insights, which Meta refreshes only every 24h.
// The Page publishes videos, so views and engagement (likes + comments) come from
// /{page}/videos; /posts would additionally require pages_read_user_content.
// Each video's post (via /published_posts) adds the real publish time — a video's own
// created_time is when it was uploaded, often days before a scheduled post — and shares.
import { fetchJSON, collectPages, sum } from "./http.js";

const {
  FACEBOOK_PAGE_ID: pageId,
  FACEBOOK_ACCESS_TOKEN: accessToken,
  FACEBOOK_GRAPH_VERSION: version = "v27.0",
} = process.env;

export const facebookConfigured = Boolean(pageId && accessToken);

const graph = (path, params = {}) =>
  fetchJSON(`https://graph.facebook.com/${version}/${path}?${new URLSearchParams({ ...params, access_token: accessToken })}`);

const pager = (path, fields) =>
  collectPages(async (after) => {
    const page = await graph(path, { fields, limit: "100", ...(after && { after }) });
    return { items: page.data || [], next: page.paging?.next ? page.paging.cursors?.after : null };
  });

const VIDEO_FIELDS =
  "title,description,created_time,permalink_url,views,likes.summary(total_count).limit(0),comments.summary(total_count).limit(0)";
const EXTRA_FIELDS = "length,picture,post_id";

// Extras only feed the video detail page; if Graph rejects them, fall back to the basic fields.
const loadVideos = () =>
  pager(`${pageId}/videos`, `${VIDEO_FIELDS},${EXTRA_FIELDS}`).catch((err) => {
    console.error("[social-stats] facebook extra fields:", err.message);
    return pager(`${pageId}/videos`, VIDEO_FIELDS);
  });

// Photo/status posts have no /videos entry; their views come from post insights
// (post_media_view, lifetime). That needs the read_insights permission on the token:
// without it Graph silently omits `insights`, and those posts count as 0 views.
const POST_FIELDS = "created_time,shares,status_type,message,permalink_url,full_picture";
const loadPosts = () =>
  pager(`${pageId}/published_posts`, `${POST_FIELDS},insights.metric(post_media_view).period(lifetime)`)
    .catch((err) => {
      console.error("[social-stats] facebook post insights:", err.message);
      return pager(`${pageId}/published_posts`, POST_FIELDS);
    })
    .catch((err) => {
      console.error("[social-stats] facebook posts:", err.message);
      return [];
    });

// Posts whose views are not already counted through /videos.
const NON_VIDEO_POSTS = new Set(["added_photos", "mobile_status_update", "shared_story"]);
const postViews = (p) => {
  const v = p.insights?.data?.find((m) => m.name === "post_media_view")?.values?.[0]?.value;
  return Number.isFinite(v) ? v : null;
};

export async function getFacebookStats() {
  const [pageInfo, videos, posts] = await Promise.all([
    graph(pageId, { fields: "followers_count" }),
    loadVideos(),
    loadPosts(),
  ]);
  const postById = new Map(posts.map((p) => [p.id, p]));
  const photoPosts = posts
    .filter((p) => NON_VIDEO_POSTS.has(p.status_type))
    .map((p) => ({
      id: p.id,
      kind: p.status_type,
      title: p.message || "",
      date: p.created_time,
      url: p.permalink_url,
      views: postViews(p),
      shares: p.shares?.count ?? 0,
      thumbnail: p.full_picture || null,
    }));
  const videoViews = sum(videos, (v) => v.views);
  const photoViews = sum(photoPosts, (p) => p.views);

  return {
    followers: pageInfo.followers_count,
    // Reels/videos plus photo & status posts (the latter only once the token has read_insights).
    views: videoViews + photoViews,
    videoViews,
    postViews: photoViews,
    postViewsAvailable: photoPosts.some((p) => p.views !== null),
    posts: photoPosts,
    engagements: sum(videos, (v) => v.likes?.summary?.total_count) + sum(videos, (v) => v.comments?.summary?.total_count),
    videos: videos.length,
    items: videos.map((v) => {
      const likes = v.likes?.summary?.total_count;
      const comments = v.comments?.summary?.total_count;
      const post = v.post_id ? postById.get(`${pageId}_${v.post_id}`) : undefined;
      return {
        id: v.id,
        title: v.title || v.description || "",
        date: v.created_time,
        url: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : undefined,
        views: v.views || 0,
        engagements: (likes || 0) + (comments || 0),
        likes: likes ?? null,
        comments: comments ?? null,
        // Graph omits `shares` on a post nobody has shared.
        shares: post ? post.shares?.count ?? 0 : null,
        duration: Number.isFinite(v.length) ? Math.round(v.length) : null,
        thumbnail: v.picture || null,
        publishedAt: post?.created_time,
      };
    }),
  };
}
