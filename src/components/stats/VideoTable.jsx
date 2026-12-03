import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PLATFORMS, platformByKey, compact, exact, percent, shortDate, headline, parseDate } from "./platforms";
import { videoPath } from "../../routes";

const COLUMNS = [
  { key: "views", label: "Views" },
  { key: "engagements", label: "Engagements" },
  { key: "rate", label: "Rate" },
  { key: "date", label: "Posted" },
];

// Views split by platform: one stacked bar (length = share of the top video) and the numbers.
function ViewsSplit({ group, maxViews }) {
  const parts = PLATFORMS.filter((p) => group.byPlatform[p.key]).map((p) => ({ ...p, views: group.byPlatform[p.key].views }));
  return (
    <>
      <span className="mt-1 flex h-1 gap-0.5 overflow-hidden rounded-full" style={{ width: `${(group.views / maxViews) * 100}%` }}>
        {parts.map((p) =>
          p.views ? <span key={p.key} className={`block h-1 ${p.bg}`} style={{ flexGrow: p.views }} /> : null
        )}
      </span>
      <span className="mt-1 flex justify-end gap-2 text-[11px] text-muted">
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1 whitespace-nowrap">
            <FontAwesomeIcon icon={p.icon} style={{ color: p.color }} aria-label={p.label} />
            {compact(p.views)}
          </span>
        ))}
      </span>
    </>
  );
}

// `rows`: per-platform items ({ platform, groupKey, ... }) or, with `grouped`, cross-platform
// groups from groupVideos. Every row opens the video's detail page.
export default function VideoTable({ rows: input, grouped = false, showPlatform }) {
  const navigate = useNavigate();
  const [sort, setSort] = useState("views");
  const [expanded, setExpanded] = useState(false);
  const rows = [...input]
    .map((v) => ({ ...v, rate: v.views ? v.engagements / v.views : 0, to: videoPath(grouped ? v.key : v.groupKey) }))
    .sort((a, b) => (sort === "date" ? parseDate(b.sortDate) - parseDate(a.sortDate) : b[sort] - a[sort]));
  const shown = expanded ? rows : rows.slice(0, 10);
  const maxViews = Math.max(...rows.map((r) => r.views), 1);
  const noun = grouped ? "videos" : "uploads";

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-semibold">Video</th>
              {COLUMNS.map((c) => (
                <th key={c.key} className="px-2 py-2 text-right font-semibold" aria-sort={sort === c.key ? "descending" : "none"}>
                  <button type="button" onClick={() => setSort(c.key)} className={sort === c.key ? "text-ink" : "hover:text-ink"}>
                    {c.label}
                    {sort === c.key && " ↓"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((v) => {
              const p = !grouped && platformByKey[v.platform];
              return (
                <tr
                  key={grouped ? v.key : `${v.platform}-${v.id}`}
                  onClick={() => navigate(v.to)}
                  className="cursor-pointer border-b border-line/60 hover:bg-subtle/60"
                >
                  <td className="py-2 pr-3">
                    {/* The link carries keyboard access; the row click is a larger mouse target. */}
                    <Link to={v.to} onClick={(e) => e.stopPropagation()} className="flex items-start gap-2 text-body hover:text-accent">
                      {grouped ? (
                        <span className="mt-1 flex shrink-0 gap-1" aria-label={v.platforms.map((k) => platformByKey[k].label).join(", ")}>
                          {v.platforms.map((k) => (
                            <FontAwesomeIcon key={k} icon={platformByKey[k].icon} style={{ color: platformByKey[k].color }} />
                          ))}
                        </span>
                      ) : (
                        showPlatform && <FontAwesomeIcon icon={p.icon} className="mt-1 shrink-0" style={{ color: p.color }} aria-label={p.label} />
                      )}
                      <span className="line-clamp-2">{headline(v.title) || "(untitled)"}</span>
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-right">
                    <span className="font-semibold tabular-nums text-ink">{exact(v.views)}</span>
                    {grouped ? (
                      <ViewsSplit group={v} maxViews={maxViews} />
                    ) : (
                      <span className="mt-1 block h-1 rounded-full bg-subtle">
                        <span className={`block h-1 rounded-full ${p.bg}`} style={{ width: `${(v.views / maxViews) * 100}%` }} />
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-body">{exact(v.engagements)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-body">{percent(v.rate)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-muted">{shortDate(v.sortDate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <button type="button" onClick={() => setExpanded(!expanded)} className="text-sm font-semibold text-accent hover:underline">
          {expanded ? "Show top 10" : `Show all ${rows.length} ${noun}`}
        </button>
      )}
    </div>
  );
}
