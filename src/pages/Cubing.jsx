import { useMemo, useState } from "react";
import Section from "../components/ui/Section";
import { Tile } from "../components/stats/Card";
import YouTubePlayer from "../components/cubing/YouTubePlayer";
import { useWca, useCubingVideos, useOnCam } from "../hooks/useCubing";
import {
  WCA_URL,
  YOUTUBE_CHANNEL,
  intro,
  EVENTS,
  EVENT_ORDER,
  relays,
  ONCAM_LIMIT,
  ONCAM_TARGET,
  ONCAM_444_LIMIT,
  ONCAM_444_MANIFEST,
  ONCAM_555_LIMIT,
  ONCAM_555_MANIFEST,
  homeBests,
  VIDEO_GROUPS,
} from "../data/cubing";

// WCA results are centiseconds (-1 DNF, -2 DNS, 0 none); FMC is a move count and Multi-Blind packs points/time.
function fmt(value, event) {
  if (value === -1) return "DNF";
  if (value === -2) return "DNS";
  if (!value || value < 0) return "—";
  if (event === "333fm") return value > 1000 ? (value / 100).toFixed(2) : String(value);
  if (event === "333mbf") {
    const missed = value % 100;
    const secs = Math.floor(value / 100) % 100000;
    const diff = 99 - Math.floor(value / 1e7);
    return `${diff + missed}/${diff + 2 * missed} ${clock(secs * 100).replace(/\.00$/, "")}`;
  }
  return clock(value);
}
function clock(cs) {
  const m = Math.floor(cs / 6000);
  const s = ((cs % 6000) / 100).toFixed(2);
  return m ? `${m}:${s.padStart(5, "0")}` : s;
}
const secs = (t) => clock(Math.round(t * 100));
const byEvent = (a, b) => EVENT_ORDER.indexOf(a) - EVENT_ORDER.indexOf(b);
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtDate = (d) => day.format(new Date(d));
const FINALS = new Set(["f", "c"]);
const ROUND = { 1: "R1", 2: "R2", 3: "R3", d: "R1", e: "R2", g: "R3", f: "Final", c: "Final", b: "Final", h: "R1" };

// Per competition and event: best single/average, place in the last round, and whether it set a PR.
function competitionRows(competitions) {
  const best = {};
  return competitions.map((comp) => {
    const events = {};
    for (const r of comp.results) (events[r.event_id] ||= []).push(r);
    const rows = Object.keys(events)
      .sort(byEvent)
      .map((ev) => {
        const rounds = events[ev].sort((a, b) => a.id - b.id);
        const pick = (k) => Math.min(...rounds.map((r) => r[k]).filter((v) => v > 0), Infinity);
        const single = pick("best");
        const average = pick("average");
        const last = rounds[rounds.length - 1];
        const prev = (best[ev] ||= { single: Infinity, average: Infinity });
        const pr = { single: single < prev.single, average: average < prev.average };
        prev.single = Math.min(prev.single, single);
        prev.average = Math.min(prev.average, average);
        return {
          ev,
          single: single === Infinity ? null : single,
          average: average === Infinity ? null : average,
          pr,
          place: last.pos,
          round: ROUND[last.round_type_id] || last.round_type_id,
          podium: FINALS.has(last.round_type_id) && last.pos <= 3 && last.best > 0 ? last.pos : null,
        };
      });
    return { ...comp, rows };
  });
}

const PR = () => <span className="ml-1 rounded bg-accent-soft px-1 text-[10px] font-bold text-accent">PR</span>;
const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };

function Records({ wca }) {
  const events = Object.keys(wca.records).sort(byEvent);
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="bg-subtle text-left text-xs uppercase tracking-wide text-muted">
          <tr>
            <th className="px-4 py-2">Event</th>
            <th className="px-4 py-2 text-right">Single</th>
            <th className="hidden px-4 py-2 text-right sm:table-cell">NR · CR · WR</th>
            <th className="px-4 py-2 text-right">Average</th>
            <th className="hidden px-4 py-2 text-right sm:table-cell">NR · CR · WR</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {events.map((ev) => {
            const { single, average } = wca.records[ev];
            const ranks = (r) => (r ? `${r.country_rank} · ${r.continent_rank.toLocaleString()} · ${r.world_rank.toLocaleString()}` : "");
            return (
              <tr key={ev}>
                <td className="px-4 py-2 font-medium text-ink">{EVENTS[ev] || ev}</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums text-ink">{single ? fmt(single.best, ev) : "—"}</td>
                <td className="hidden px-4 py-2 text-right tabular-nums text-muted sm:table-cell">{ranks(single)}</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums text-ink">{average ? fmt(average.best, ev) : "—"}</td>
                <td className="hidden px-4 py-2 text-right tabular-nums text-muted sm:table-cell">{ranks(average)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Timeline({ wca }) {
  const comps = useMemo(() => competitionRows(wca.competitions).reverse(), [wca]);
  return (
    <ol className="relative space-y-6 border-l-2 border-line pl-6">
      {comps.map((c) => (
        <li key={c.id} className="relative">
          <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-card bg-accent" />
          <p className="text-sm font-semibold text-muted">
            {fmtDate(c.date)} · {c.city}
          </p>
          <a href={`https://www.worldcubeassociation.org/competitions/${c.id}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink hover:underline">
            {c.name}
          </a>
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {c.rows.map((r) => (
              <li key={r.ev} className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1">
                <span className="text-body">
                  {r.podium && <span className="mr-1">{MEDAL[r.podium]}</span>}
                  {EVENTS[r.ev] || r.ev}
                  <span className="ml-1 text-xs text-faint">
                    #{r.place} {r.round}
                  </span>
                </span>
                <span className="tabular-nums text-ink">
                  {fmt(r.single, r.ev)}
                  {r.pr.single && <PR />}
                  {r.average && (
                    <>
                      <span className="text-faint"> / </span>
                      {fmt(r.average, r.ev)}
                      {r.pr.average && <PR />}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Relay() {
  const best = [...relays].sort((a, b) => a.time - b.time)[0];
  const max = Math.max(...best.splits.map(([, t]) => t));
  return (
    <div className={`grid items-start gap-6 ${best.vertical ? "sm:grid-cols-[minmax(0,20rem)_minmax(16rem,1fr)]" : "lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,1fr)]"}`}>
      {best.video ? (
        <YouTubePlayer id={best.video} vertical={best.vertical} title={`${best.name} ${secs(best.time)}`} />
      ) : (
        <p className="text-muted">Video coming soon.</p>
      )}
      <div className="space-y-4 rounded-xl border border-line bg-card p-5">
        <div>
          <p className="text-sm text-muted">{best.name} · {fmtDate(best.date)}</p>
          <p className="text-4xl font-bold tabular-nums text-ink">{secs(best.time)}</p>
        </div>
        <ul className="space-y-2">
          {best.splits.map(([cube, t]) => (
            <li key={cube} className="grid grid-cols-[3rem_1fr_4.5rem] items-center gap-3 text-sm">
              <span className="font-medium text-body">{cube}</span>
              <span className="h-2 rounded-full bg-accent" style={{ width: `${(t / max) * 100}%` }} />
              <span className="text-right tabular-nums text-ink">{secs(t)}</span>
            </li>
          ))}
        </ul>
        {relays.length > 1 && (
          <p className="text-xs text-faint">
            Other runs: {relays.filter((r) => r !== best).map((r) => secs(r.time)).join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}

// A solve's counted result, "+" marking a +2 penalty (the clip shows the raw timer reading).
const result = (s) => `${secs(s.result)}${s.penalty ? "+" : ""}`;

function ClipPlayer({ solve, autoPlay }) {
  return (
    <div className="space-y-2">
      <video
        key={solve.id}
        src={`${solve.url}#t=${solve.start ?? 0}`}
        controls
        playsInline
        preload="metadata"
        autoPlay={autoPlay}
        className="aspect-video w-full rounded-xl bg-black"
      />
      <p className="text-sm text-muted">
        <span className="font-semibold text-ink tabular-nums">{result(solve)}</span>
        {solve.penalty && <span> · timer {secs(solve.time)}, +2</span>} · {fmtDate(solve.date)}
      </p>
    </div>
  );
}

const NO_FALLBACK = [];

// `extraTiles` gets the solves and returns event-specific tiles (3x3: sub-8 and the 8.50 goal).
function OnCam({ manifest, limit, fallback, event = "3x3", extraTiles }) {
  const data = useOnCam(manifest, limit, fallback);
  const [picked, setPicked] = useState(0);
  const [played, setPlayed] = useState(false);
  if (!data) return <p className="text-muted">Loading solves…</p>;
  const { solves, source } = data;
  if (!solves.length) return <p className="text-muted">No solves yet.</p>;
  const counted = solves.filter((s) => !s.penalty);
  const current = solves[picked] || solves[0];
  const extra = extraTiles ? extraTiles(solves) : null;
  return (
    <div className="space-y-5">
      <div className={`grid grid-cols-2 gap-3 ${extra ? "sm:grid-cols-4" : ""}`}>
        <Tile label="Best" value={result(solves[0])} />
        <Tile label={`Mean of top ${solves.length}`} value={secs(solves.reduce((t, s) => t + s.result, 0) / solves.length)} hint={counted.length < solves.length ? `${solves.length - counted.length} with +2` : undefined} />
        {extra}
      </div>
      {source === "clips" ? (
        <ClipPlayer solve={current} autoPlay={played} />
      ) : (
        <YouTubePlayer key={picked} id={current.video} start={current.at || 0} autoPlay={played} title={`${result(current)} ${event} solve`} />
      )}
      <p className="text-sm text-muted">Tap a time to play that solve.</p>
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
        {solves.map((s, i) => (
          <li key={s.id || `${s.time}-${i}`}>
            <button
              type="button"
              onClick={() => {
                setPicked(i);
                setPlayed(true);
              }}
              title={fmtDate(s.date)}
              className={`w-full rounded-lg border px-2 py-2 text-left transition hover:border-accent ${picked === i ? "border-accent bg-accent-soft" : "border-line bg-card"}`}
            >
              <span className={`block text-[11px] font-semibold ${i === 0 ? "text-amber-500" : "text-faint"}`}>#{i + 1}</span>
              <span className="block text-lg font-bold tabular-nums text-ink">{result(s)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Videos() {
  const videos = useCubingVideos();
  const [group, setGroup] = useState("all");
  if (!videos) return <p className="text-muted">Loading videos…</p>;
  const shown = group === "all" ? videos : videos.filter((v) => v.group === group);
  const chip = (key, label, n) => (
    <button
      key={key}
      type="button"
      onClick={() => setGroup(key)}
      className={`rounded-full border px-3 py-1 text-sm transition ${group === key ? "border-ink bg-inverse text-on-inverse" : "border-line text-body hover:bg-subtle"}`}
    >
      {label} <span className="text-xs opacity-70">{n}</span>
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {chip("all", "All", videos.length)}
        {VIDEO_GROUPS.map((g) => chip(g.key, g.label, videos.filter((v) => v.group === g.key).length))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((v) => (
          <figure key={v.id} className="space-y-2">
            <YouTubePlayer id={v.id} title={v.title} />
            <figcaption>
              <p className="line-clamp-2 text-sm font-medium text-ink">{v.title}</p>
              <p className="text-xs text-muted">{fmtDate(v.date)}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      <a href={YOUTUBE_CHANNEL} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-accent hover:underline">
        All videos on YouTube →
      </a>
    </div>
  );
}

export default function Cubing() {
  const wca = useWca();
  return (
    <>
      <Section title="Cubing Journey">
        <p className="text-lg leading-relaxed text-body">{intro}</p>
        {wca && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="WCA competitions" value={wca.competitionCount} />
            <Tile label="Since" value={wca.competitions[0]?.date.slice(0, 4)} />
            <Tile label="Events with a result" value={Object.keys(wca.records).length} />
            <Tile label="Medals" value={wca.medals.total} hint={wca.medals.total ? `${wca.medals.gold}🥇 ${wca.medals.silver}🥈 ${wca.medals.bronze}🥉` : undefined} />
          </div>
        )}
        <a href={WCA_URL} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-accent hover:underline">
          WCA profile 2017HUYN10 →
        </a>
      </Section>

      <Section title="Official records">
        {wca === null && <p className="text-muted">Loading from the WCA…</p>}
        {wca === false && <p className="text-muted">The WCA website is not answering right now.</p>}
        {wca && <Records wca={wca} />}
        <p className="text-xs text-faint">Live from the World Cube Association · ranks are national · continental · world.</p>
      </Section>

      <Section title="Best relay">
        <Relay />
      </Section>

      <Section title={`Top ${ONCAM_LIMIT} on-cam 3x3 solves`}>
        <p className="text-body">The fastest unofficial singles from filmed home sessions, timed with csTimer. Faster solves push the slowest out — the goal is all {ONCAM_LIMIT} at or under {ONCAM_TARGET.toFixed(2)}.</p>
        <OnCam
          extraTiles={(solves) => (
            <>
              <Tile label="Sub-8" value={solves.filter((s) => s.result < 8).length} />
              <Tile label={`Goal: ${ONCAM_LIMIT} at ≤ ${ONCAM_TARGET.toFixed(2)}`} value={`${solves.filter((s) => s.result <= ONCAM_TARGET + 1e-9).length} / ${ONCAM_LIMIT}`} />
            </>
          )}
        />
      </Section>

      <Section title={`Top ${ONCAM_444_LIMIT} on-cam 4x4 solves`}>
        <p className="text-body">The fastest unofficial 4x4 singles from filmed home sessions. Only the best {ONCAM_444_LIMIT} stay — a faster solve pushes the slowest out.</p>
        <OnCam manifest={ONCAM_444_MANIFEST} limit={ONCAM_444_LIMIT} fallback={NO_FALLBACK} event="4x4" />
      </Section>

      <Section title={`Top ${ONCAM_555_LIMIT} on-cam 5x5 solves`}>
        <p className="text-body">The fastest unofficial 5x5 singles from filmed home sessions. Only the best {ONCAM_555_LIMIT} stay — a faster solve pushes the slowest out.</p>
        <OnCam manifest={ONCAM_555_MANIFEST} limit={ONCAM_555_LIMIT} fallback={NO_FALLBACK} event="5x5" />
      </Section>

      <Section title="Home bests">
        <div className="grid gap-5 sm:grid-cols-2">
          {homeBests.map((b) => (
            <figure key={b.video} className="space-y-2">
              <YouTubePlayer id={b.video} title={`${b.event} ${b.result}`} />
              <figcaption className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-body">
                  {b.event}
                  {b.note && <span className="text-faint"> · {b.note}</span>}
                </span>
                <span className="text-lg font-bold tabular-nums text-ink">{b.result}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      {wca && (
        <Section title="Competition timeline">
          <Timeline wca={wca} />
        </Section>
      )}

      <Section title="Videos">
        <Videos />
      </Section>
    </>
  );
}
