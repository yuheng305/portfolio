// Clusters per-platform items into "videos": the same upload on TikTok, YouTube and Facebook.
// Pure (no React), so scripts/checkGrouping.mjs can run it against the live API.
//
// Rules: at most one item per platform per group. Normally the items were published within
// MAX_GAP_H of each other (uploads go out in the same 11:30 / 20:00 VN slot) with the same
// length; items further apart need very similar text. TikTok and Facebook captions are
// near-identical; YouTube titles are rewritten, so for them slot and length matter more.
// Pairs are joined best score first.

const PLATFORM_ORDER = ["tiktok", "youtube", "facebook"];
const MAX_GAP_H = 3;
// Pairs further apart in time than MAX_GAP_H join only on very similar text, never beyond LONG_GAP_H.
const LONG_GAP_H = 72;
const STRONG_SIM = 0.6;
const MIN_SIM = 0.08;
const HEAD_TOKENS = 40;

export const itemKey = (item) => `${item.platform}-${item.id}`;
export const publishTime = (item) => Date.parse(normaliseDate(item.publishedAt || item.date));

// Facebook writes "+0000" offsets, which older Safari can't parse.
const normaliseDate = (d) => String(d).replace(/([+-]\d{2})(\d{2})$/, "$1:$2");

export function tokens(text) {
  return (text || "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((t) => t.length > 1 || /\d/.test(t))
    .slice(0, HEAD_TOKENS);
}

// IDF-weighted overlap of the two token sets, normalised by the smaller set (0..1):
// channel-wide words ("toan", "hsg", "imo") count little, years and names count a lot.
export function makeSimilarity(items) {
  const sets = new Map(items.map((it) => [it, new Set(tokens(it.title))]));
  const df = new Map();
  for (const set of sets.values()) for (const t of set) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log((items.length + 1) / (df.get(t) || 1));
  const weight = (set) => [...set].reduce((s, t) => s + idf(t), 0);
  return (a, b) => {
    const A = sets.get(a);
    const B = sets.get(b);
    let shared = 0;
    for (const t of A) if (B.has(t)) shared += idf(t);
    const norm = Math.min(weight(A), weight(B));
    return norm ? shared / norm : 0;
  };
}

// The same upload has the same length everywhere (±1–2 s of re-encoding). Length keeps a
// full YouTube solution apart from the Short it was cut from, and settles same-slot pairs
// whose texts differ (YouTube titles). Facebook sometimes carries a re-cut, hence "close".
const lengthGap = (a, b) => (a.duration && b.duration ? Math.abs(a.duration - b.duration) : null);
const sameLength = (a, b) => (lengthGap(a, b) ?? 0) <= 3;
const closeLength = (a, b) => (lengthGap(a, b) ?? 0) <= 0.1 * Math.max(a.duration, b.duration);

// Pair score (higher joins first), or null if the two can't be the same video.
function compatible(a, b, sim) {
  const gapH = Math.abs(publishTime(a) - publishTime(b)) / 3600_000;
  const s = sim(a, b);
  if (gapH <= MAX_GAP_H && ((sameLength(a, b) && s >= MIN_SIM) || (closeLength(a, b) && s >= 0.5))) return 2 + s - gapH * 0.01;
  // Facebook and YouTube copies scheduled a day or two later, matched on their text.
  if (gapH <= LONG_GAP_H && ((closeLength(a, b) && s >= STRONG_SIM) || s >= 0.9)) return s - gapH * 0.001;
  return null;
}

function makeGroup(items) {
  const sorted = [...items].sort((a, b) => publishTime(a) - publishTime(b) || PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform));
  const byPlatform = Object.fromEntries(sorted.map((it) => [it.platform, it]));
  const sum = (m) => sorted.reduce((t, it) => t + (it[m] || 0), 0);
  return {
    key: itemKey(sorted[0]),
    items: sorted,
    byPlatform,
    platforms: PLATFORM_ORDER.filter((p) => byPlatform[p]),
    title: (byPlatform.tiktok || byPlatform.facebook || sorted[0]).title,
    date: sorted[0].publishedAt || sorted[0].date,
    views: sum("views"),
    engagements: sum("engagements"),
  };
}

// items: [{ platform, id, title, date, publishedAt?, views, engagements, ... }]
// links: [["tiktok:123", "youtube:abc"], ...] manual overrides (src/data/videoLinks.js).
export default function groupVideos(items, links = []) {
  const byRef = new Map(items.map((it) => [`${it.platform}:${it.id}`, it]));
  const fixed = new Set();
  const groups = [];
  for (const link of links) {
    const members = link.map((ref) => byRef.get(ref)).filter((it) => it && !fixed.has(it));
    if (members.length === 0) continue;
    members.forEach((it) => fixed.add(it));
    groups.push(members);
  }

  const free = items.filter((it) => !fixed.has(it));
  const sim = makeSimilarity(items);
  const pairs = [];
  for (let i = 0; i < free.length; i += 1) {
    for (let j = i + 1; j < free.length; j += 1) {
      const a = free[i];
      const b = free[j];
      if (a.platform === b.platform) continue;
      const score = compatible(a, b, sim);
      if (score !== null) pairs.push({ a, b, score });
    }
  }
  pairs.sort((p, q) => q.score - p.score);

  // Greedy merge, best pairs first; a merge must keep one item per platform and every
  // cross pair in the merged group must itself be compatible.
  const groupOf = new Map(free.map((it) => [it, [it]]));
  for (const { a, b } of pairs) {
    const ga = groupOf.get(a);
    const gb = groupOf.get(b);
    if (ga === gb) continue;
    if (ga.some((x) => gb.some((y) => x.platform === y.platform))) continue;
    if (!ga.every((x) => gb.every((y) => compatible(x, y, sim) !== null))) continue;
    const merged = [...ga, ...gb];
    merged.forEach((it) => groupOf.set(it, merged));
  }
  groups.push(...new Set(groupOf.values()));

  return groups.map(makeGroup).sort((g, h) => publishTime(h.items[0]) - publishTime(g.items[0]));
}

// Finds the group a shared link points at: its key, or any member's platform-id
// (keys stay resolvable if a later upload on another platform joins the group).
export function findGroup(groups, key) {
  return groups.find((g) => g.key === key || g.items.some((it) => itemKey(it) === key));
}

export const flattenItems = (platforms) =>
  PLATFORM_ORDER.flatMap((p) => (platforms?.[p]?.items || []).map((it) => ({ ...it, platform: p })));
