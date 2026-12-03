// Prints the cross-platform video groups for the live API, to eyeball for mismatches.
// Usage: node scripts/checkGrouping.mjs [url]
// src/ has no "type": "module" (CRA), so Node warns when it re-parses these files as ESM.
process.removeAllListeners("warning");
const { default: groupVideos, flattenItems, publishTime } = await import("../src/components/stats/groupVideos.js");
const { default: videoLinks } = await import("../src/data/videoLinks.js");

const url = process.argv[2] || "https://portfolio-nqh305.vercel.app/api/social-stats";
const stats = await (await fetch(url)).json();
const groups = groupVideos(flattenItems(stats.platforms), videoLinks);
const vn = (it) => new Date(publishTime(it) + 7 * 3600_000).toISOString().slice(5, 16).replace("T", " ");

const counts = {};
for (const g of [...groups].reverse()) {
  const label = g.platforms.map((p) => p[0].toUpperCase()).join("");
  counts[label] = (counts[label] || 0) + 1;
  console.log(`\n${g.key}  [${label}]`);
  for (const it of g.items) console.log(`  ${it.platform.padEnd(8)} ${vn(it)} ${String(it.duration ?? "?").padStart(4)}s  ${it.title.replace(/\s+/g, " ").slice(0, 90)}`);
}
console.log(`\n${groups.length} groups`, counts);
