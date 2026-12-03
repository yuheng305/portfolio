// Manual fixes for the cross-platform grouping in components/stats/groupVideos.js.
// Each entry lists items that are the same upload ("platform:id"); listed items are grouped
// exactly as written and never matched automatically. A single-item entry keeps it alone.
const videoLinks = [
  // 8 Nov 2026, the first batch: TikTok went out ~5 h before YouTube and Facebook, and the
  // VMO 2019 Bài 3 and Bài 5 cuts have the same length, so time and length can't tell them apart.
  ["tiktok:7705759815074729236", "youtube:GtlEdLlejVg", "facebook:1101004616263455"], // VMO 2019 Bài 1
  ["tiktok:7705787892412566804", "youtube:g_vmvPKEqv8", "facebook:1575834257645123"], // VMO 2019 Bài 3
  ["tiktok:7705760131958623508", "youtube:XQgfIvN--_0", "facebook:1104167595740173"], // VMO 2019 Bài 5
];

export default videoLinks;
