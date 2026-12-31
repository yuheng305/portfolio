#!/usr/bin/env node
// Manage the on-cam solve clips shown on /cubing. Clips and the list live in the
// Vercel Blob store "cubing-clips"; the page reads oncam/manifest.json, so adding or
// removing a solve needs no rebuild and no YouTube upload.
//
//   node scripts/cubing.mjs add <clip.mp4> <time> [--date YYYY-MM-DD] [--plus2] [--start 0]
//   node scripts/cubing.mjs remove <id>
//   node scripts/cubing.mjs list
//   node scripts/cubing.mjs prune [100]               (keep the fastest N, delete the rest)
//   node scripts/cubing.mjs publish                    (re-upload the local manifest)
//   node scripts/cubing.mjs sync <manifest_src.json>   (bulk upload, skips clips already there)
//
// Add --event 555 (any WCA event id) to manage another event's list, kept apart from 3x3:
// oncam/555/manifest.json and oncam/555/<id>.mp4. 3x3 keeps the original oncam/ paths.
//
// <time> is the timer reading; with --plus2 the counted result is time + 2.
// Clips are re-encoded to 720p before upload. Needs BLOB_READ_WRITE_TOKEN in .env.
import { put, list, del } from "@vercel/blob";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, basename } from "node:path";

const EVENT = (() => {
  const i = process.argv.indexOf("--event");
  return i < 0 ? "333" : process.argv[i + 1];
})();
const DIR = EVENT === "333" ? "oncam" : `oncam/${EVENT}`;
const MANIFEST = `${DIR}/manifest.json`;
// The Blob CDN caches the manifest for 60 s, so a read right after a write is stale. The local
// mirror is the source of truth; the remote copy is only read when there is no mirror.
const LOCAL = join(homedir(), `Movies/rubik-clips/web/manifest${EVENT === "333" ? "" : `-${EVENT}`}.json`);

function loadEnv() {
  const p = new URL("../.env", import.meta.url);
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
loadEnv();
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN missing (put it in .env)");
  process.exit(1);
}

async function readManifest() {
  if (existsSync(LOCAL)) return JSON.parse(readFileSync(LOCAL, "utf8"));
  const { blobs } = await list({ prefix: MANIFEST });
  const hit = blobs.find((b) => b.pathname === MANIFEST);
  if (!hit) return { updated: null, solves: [] };
  return fetch(`${hit.url}?t=${Date.now()}`).then((r) => r.json());
}

async function writeManifest(m) {
  m.solves.sort((a, b) => a.result - b.result || a.date.localeCompare(b.date));
  m.updated = new Date().toISOString();
  writeFileSync(LOCAL, JSON.stringify(m, null, 1));
  const r = await put(MANIFEST, JSON.stringify(m, null, 1), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });
  console.log(`manifest: ${m.solves.length} solves -> ${r.url}`);
}

function encode(src) {
  const out = join(mkdtempSync(join(tmpdir(), "cubing-")), "clip.mp4");
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", src, "-vf", "scale=-2:720",
    "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart", out]);
  return out;
}

async function upload(id, file) {
  const r = await put(`${DIR}/${id}.mp4`, readFileSync(file), {
    access: "public",
    contentType: "video/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 31536000,
  });
  return r.url;
}

function entry({ id, time, plus2, date, start, url }) {
  const t = Math.round(time * 100) / 100;
  return { id, time: t, penalty: plus2 ? "+2" : null, result: Math.round((t + (plus2 ? 2 : 0)) * 100) / 100, date, start, url };
}

const [cmd, ...args] = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args[i + 1];
};

if (cmd === "add") {
  const [clip, time] = args;
  if (!clip || !time) throw new Error("usage: add <clip.mp4> <time> [--date] [--plus2] [--start]");
  const date = flag("--date", new Date().toISOString().slice(0, 10));
  const plus2 = args.includes("--plus2");
  const m = await readManifest();
  let id = `${date.replaceAll("-", "")}-${Number(time).toFixed(2)}`;
  for (let n = 2; m.solves.some((s) => s.id === id); n++) id = `${date.replaceAll("-", "")}-${Number(time).toFixed(2)}-${n}`;
  const url = await upload(id, encode(clip));
  m.solves.push(entry({ id, time: Number(time), plus2, date, start: Number(flag("--start", 0)), url }));
  await writeManifest(m);
  console.log(`added ${id}`);
} else if (cmd === "remove") {
  const [id] = args;
  const m = await readManifest();
  const s = m.solves.find((x) => x.id === id);
  if (!s) throw new Error(`no solve ${id}`);
  m.solves = m.solves.filter((x) => x.id !== id);
  await writeManifest(m);
  await del(s.url);
  console.log(`removed ${id}`);
} else if (cmd === "prune") {
  // Keep the fastest N (default 100); slower solves are deleted from the store.
  const keep = Number(args[0] || 100);
  const m = await readManifest();
  m.solves.sort((a, b) => a.result - b.result || a.date.localeCompare(b.date));
  const out = m.solves.slice(keep);
  m.solves = m.solves.slice(0, keep);
  await writeManifest(m);
  for (const s of out) {
    await del(s.url);
    console.log(`popped ${s.id} (${s.result.toFixed(2)})`);
  }
} else if (cmd === "publish") {
  await writeManifest(await readManifest());
} else if (cmd === "list") {
  const m = await readManifest();
  m.solves.forEach((s, i) => console.log(`${String(i + 1).padStart(2)}  ${s.result.toFixed(2)}${s.penalty ? "+" : " "}  ${s.date}  ${s.id}`));
} else if (cmd === "sync") {
  // Bulk: [{id, time, penalty, date, start, file}] with files already encoded.
  const items = JSON.parse(readFileSync(args[0], "utf8"));
  const m = await readManifest();
  const have = new Set(m.solves.map((s) => s.id));
  for (const it of items) {
    if (have.has(it.id)) continue;
    const url = await upload(it.id, it.file);
    m.solves.push(entry({ ...it, plus2: it.penalty === "+2", url }));
    console.log(`up ${it.id} (${basename(it.file)})`);
  }
  await writeManifest(m);
} else {
  console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 12).join("\n"));
}
