import { faTiktok, faYoutube, faFacebook } from "@fortawesome/free-brands-svg-icons";

// Fixed order and colour per platform: a filter never repaints a platform.
export const PLATFORMS = [
  { key: "tiktok", label: "TikTok", icon: faTiktok, color: "rgb(var(--c-tiktok))", bg: "bg-tiktok" },
  { key: "youtube", label: "YouTube", icon: faYoutube, color: "rgb(var(--c-youtube))", bg: "bg-youtube" },
  { key: "facebook", label: "Facebook", icon: faFacebook, color: "rgb(var(--c-facebook))", bg: "bg-facebook" },
];
export const platformByKey = Object.fromEntries(PLATFORMS.map((p) => [p.key, p]));

export const METRICS = [
  { key: "views", label: "Views" },
  { key: "followers", label: "Followers" },
  { key: "engagements", label: "Engagements" },
];

const compactFmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const exactFmt = new Intl.NumberFormat("en");
const pctFmt = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
export const compact = (n) => compactFmt.format(n);
export const exact = (n) => exactFmt.format(n);
export const percent = (r) => pctFmt.format(r);
// Facebook writes "+0000" offsets, which some browsers can't parse.
export const parseDate = (d) => new Date(String(d).replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
export const shortDate = (d) =>
  parseDate(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Ho_Chi_Minh" });
export const vnDateTime = (d) =>
  parseDate(d).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
// 172 → "2:52"
export const duration = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Facebook returns the whole description as the title; keep the first sentence
// (or two, when the first is only a short lead-in such as "Mùa hè 1974:").
export const headline = (title) => {
  const parts = (title || "").split(/(?<=[.:?!])\s|\s[–-]\s/);
  let first = parts[0];
  for (let i = 1; first.length < 25 && i < parts.length; i += 1) first += `${/[.:?!]$/.test(first) ? " " : " – "}${parts[i]}`;
  first = first.replace(/[:,;]$/, "");
  return first.length > 110 ? `${first.slice(0, 107)}…` : first;
};
