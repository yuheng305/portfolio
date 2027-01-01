// Cubing Journey data. Official results come live from the WCA API and videos from YouTube
// (/api/cubing-videos); this file holds what neither knows about: home solves, relays and notes.
// To add something new, append an entry — every list here is sorted by the page itself.

export const WCA_ID = "2017HUYN10";
export const WCA_URL = `https://www.worldcubeassociation.org/persons/${WCA_ID}`;
export const YOUTUBE_CHANNEL = "https://www.youtube.com/@nguyenquanghuy-rcs669";

export const intro =
  "I started speedcubing in 2017 and have competed in WCA competitions in Ho Chi Minh City and Buôn Ma Thuột since. " +
  "3x3 is my main event, but I still enjoy the big cubes, one-handed and the occasional blindfolded solve.";

export const EVENTS = {
  222: "2x2x2",
  333: "3x3x3",
  444: "4x4x4",
  555: "5x5x5",
  666: "6x6x6",
  777: "7x7x7",
  "333oh": "3x3 One-Handed",
  "333bf": "3x3 Blindfolded",
  "444bf": "4x4 Blindfolded",
  "555bf": "5x5 Blindfolded",
  "333mbf": "3x3 Multi-Blind",
  "333fm": "3x3 Fewest Moves",
  clock: "Clock",
  minx: "Megaminx",
  pyram: "Pyraminx",
  skewb: "Skewb",
  sq1: "Square-1",
};
export const EVENT_ORDER = Object.keys(EVENTS);

// Unofficial relays at home. Splits are per puzzle, in seconds.
export const relays = [
  {
    name: "2x2–5x5 relay",
    time: 123.0,
    date: "2026-12-23",
    splits: [
      ["2x2", 2.9],
      ["3x3", 13.3],
      ["4x4", 39.2],
      ["5x5", 67.6],
    ],
    video: "uF-GMq0iqaw",
    vertical: true,
  },
  {
    name: "2x2–5x5 relay",
    time: 125.42,
    date: "2026-12-23",
    splits: [
      ["2x2", 3.52],
      ["3x3", 12.1],
      ["4x4", 41.35],
      ["5x5", 68.45],
    ],
    video: null,
  },
];

// On-cam 3x3 singles from home sessions: the fastest ONCAM_LIMIT, working toward all of them at or under ONCAM_TARGET. Each solve is its
// own clip in the Vercel Blob store "cubing-clips", listed in oncam/manifest.json. Add or remove
// solves with `node scripts/cubing.mjs add|remove` — no rebuild or YouTube upload needed.
export const ONCAM_LIMIT = 100;
export const ONCAM_TARGET = 8.5;
export const ONCAM_MANIFEST = "https://qaka1t1dxmd1v7yf.public.blob.vercel-storage.com/oncam/manifest.json";
// On-cam 4x4 singles: only the fastest ONCAM_444_LIMIT are kept (scripts/cubing.mjs --event 444).
export const ONCAM_444_LIMIT = 10;
export const ONCAM_444_MANIFEST = "https://qaka1t1dxmd1v7yf.public.blob.vercel-storage.com/oncam/444/manifest.json";
// On-cam 5x5 singles: only the fastest ONCAM_555_LIMIT are kept (scripts/cubing.mjs --event 555).
export const ONCAM_555_LIMIT = 10;
export const ONCAM_555_MANIFEST = "https://qaka1t1dxmd1v7yf.public.blob.vercel-storage.com/oncam/555/manifest.json";

// Fallback if the manifest can't be fetched: the 30-solve YouTube compilation of 24 Dec 2026.
// `at` is the second each solve starts in it.
export const onCamCompilation = "I42_njljDo4";
const C = onCamCompilation;
export const onCamSolves = [
  { time: 6.97, date: "2026-12-23", at: 372.3 },
  { time: 7.10, date: "2026-12-23", at: 360.7 },
  { time: 7.47, date: "2026-12-24", at: 348.7 },
  { time: 7.53, date: "2026-12-24", at: 336.7 },
  { time: 7.61, date: "2026-12-23", at: 324.6 },
  { time: 7.67, date: "2026-12-23", at: 312.4 },
  { time: 7.71, date: "2026-12-24", at: 300.2 },
  { time: 7.86, date: "2026-12-24", at: 287.8 },
  { time: 7.99, date: "2026-12-24", at: 275.3 },
  { time: 8.04, date: "2026-12-24", at: 262.8 },
  { time: 8.08, date: "2026-12-24", at: 250.2 },
  { time: 8.12, date: "2026-12-24", at: 237.6 },
  { time: 8.16, date: "2026-12-23", at: 225.0 },
  { time: 8.22, date: "2026-12-24", at: 212.2 },
  { time: 8.25, date: "2026-12-23", at: 199.5 },
  { time: 8.38, date: "2026-12-24", at: 186.6 },
  { time: 8.43, date: "2026-12-23", at: 173.7 },
  { time: 8.44, date: "2026-12-24", at: 160.7 },
  { time: 8.50, date: "2026-12-23", at: 147.8 },
  { time: 8.56, date: "2026-12-23", at: 134.7 },
  { time: 8.63, date: "2026-12-24", at: 121.6 },
  { time: 8.66, date: "2026-12-23", at: 108.4 },
  { time: 8.69, date: "2026-12-24", at: 95.3 },
  { time: 8.78, date: "2026-12-24", at: 68.7 },
  { time: 8.78, date: "2026-12-24", at: 82.0 },
  { time: 8.80, date: "2026-12-23", at: 55.5 },
  { time: 8.86, date: "2026-12-24", at: 42.1 },
  { time: 8.87, date: "2026-12-23", at: 28.8 },
  { time: 8.88, date: "2026-12-24", at: 15.4 },
  { time: 8.90, date: "2026-12-23", at: 2.0 },
].map((s) => ({ video: C, result: s.time, penalty: null, ...s }));

// Home personal bests worth a card (unofficial).
export const homeBests = [
  { event: "3x3 single", result: "5.34", date: "2023-07-11", video: "Di2pC-2Ztfc" },
  { event: "3x3 single", result: "6.06", note: "so close to sub-6", date: "2022-09-05", video: "HAv5XpoqKME" },
  { event: "3x3 Blindfolded single", result: "2:52.76", date: "2024-07-23", video: "qUJ-5A31v8I" },
  { event: "4x4 Blindfolded single", result: "9:39.39", note: "first sub-10", date: "2018-07-27", video: "e0PtW19MuF0" },
];

// Which channel uploads count as cubing, and how they are grouped (first match wins, so
// reconstructions of competition solves land in their own group).
export const VIDEO_GROUPS = [
  { key: "recon", label: "Reconstructions & breakdowns", test: /\b(reconstruction|breakdown)\b/i },
  { key: "comp", label: "Competitions", test: /\b(round|final|official|open|master cube|cubing autumn|ao5)\b/i },
  { key: "home", label: "At home", test: /\b(2x2|3x3|4x4|5x5|\d?bld|blindfolded|pll|oll|pb|pr|cube|solves?|single|average|sub[ -]?\d)\b/i },
];
// Ids to force in or out when a title fools the patterns above.
export const VIDEO_INCLUDE = [];
export const VIDEO_EXCLUDE = [];

// Shown when /api/cubing-videos is unreachable (local dev without the API).
export const fallbackVideos = [
  ["K6dZagpMr4U", "2026-12-18", "3x3 Round 2 Reconstruction – Ao5 10.12 | Master Cube HCMC 2026"],
  ["0pmM2s5CLy0", "2026-12-17", "16.01 3x3 One-Handed solve reconstruction (slow motion) | Master Cube HCMC 2026"],
  ["SDIhZGw7ftQ", "2026-12-17", "8.98 3x3 solve reconstruction (slow motion) | Master Cube HCMC 2026"],
  ["60NMIZjSivM", "2026-12-13", "3x3 Round 2: 10.12 PR average – Master Cube HCMC 2026"],
  ["mjhPTbwjd58", "2026-12-13", "2x2 Round 1: 4.85 average (2.57 single) – Master Cube HCMC 2026"],
  ["Ehjc5_IwHn4", "2026-12-13", "3x3 One-Handed Round 2: 18.81 PR average (16.01 PR single) – Master Cube HCMC 2026"],
  ["FAXk4XoiRPw", "2026-12-13", "2x2 Round 2: 4.64 PR average – Master Cube HCMC 2026"],
  ["llTMlUuDIHQ", "2026-12-13", "3x3 Round 1: 10.69 average (8.98 PR single) – Master Cube HCMC 2026"],
  ["ETLB0AA2p_4", "2026-12-13", "some good solves (for me) at HCMC Master Cube 2026"],
  ["NMkcTQBPY_I", "2024-09-23", "Official 3x3 9.26 PR single [HCMC Cubing Autumn 2024]"],
  ["qUJ-5A31v8I", "2024-07-23", "3BLD single: 2:52.76 (Playing again after a long time)"],
  ["Di2pC-2Ztfc", "2023-07-11", "5.34 3x3 PR single"],
  ["cuLtXz7Us1U", "2022-11-27", "Ho Chi Minh Open 2022 4x4 final - 42.16 average"],
  ["zcN_rfLfg48", "2022-11-27", "Ho Chi Minh Open 2022 3x3 round 1 - 10.80  average"],
  ["y9hRd_DE1Eg", "2022-11-26", "Ho Chi Minh Open 2022 4x4 round 1 - 40.41 average"],
  ["vxcJMLtOzpM", "2022-11-26", "#shorts Warm-up sub 7.5 3x3 single (HCM Open 2022)"],
  ["erk0T1_HE6Y", "2022-09-06", "Breakdown of Do Quang Hung 's 7.02 3x3 NR Average"],
  ["HAv5XpoqKME", "2022-09-05", "Sub 6 fail : 6.06 PR single."],
  ["bSlFCMNKdm8", "2019-04-14", "Official 2x2 single:2.43"],
  ["fwNMGHmKpw8", "2019-04-14", "4 skips PLL in 1 scramble"],
  ["4mLVbJXts1M", "2018-08-06", "Breakdown of Nguyen Ngoc Thinh 's 5.68 single(National Record)"],
  ["e0PtW19MuF0", "2018-07-27", "4BLD PB single: 9:39:393( first sub 10:00)!!"],
  ["5EMPSIXDQTg", "2018-07-02", "5x5 blindfolded: DNF( 34:47)"],
].map(([id, date, title]) => ({ id, date, title }));
