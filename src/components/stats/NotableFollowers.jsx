import { useCallback, useEffect, useState } from "react";
import { Card } from "./Card";

// Private card: notable people who follow the channel. The list is served only by
// /api/admin/notable-followers with the admin secret, so nothing about them ships in the bundle.
// The card itself appears only for the admin: after ?admin is added to the URL once, or while a
// secret is saved in this browser.
const STORAGE_KEY = "giaima-admin-secret";

// Notability is scored on five axes; each row shows its breakdown. Competition results count only
// when the person's bio facts (age, school, career) are consistent with the result.
const TITLE_POINTS = { GS: 25, PGS: 20, TSKH: 15, TS: 10 };
const ROLE_POINTS = { professor: 10, leader: 8, principal: 8, teacher: 6, journalist: 6, creator: 6 };
const COMPETITION_POINTS = { imoG: 20, imoS: 16, imoB: 12, imoHM: 8, vmo1: 8, vmo2: 5, olympiaFinal: 8 };
const OTHER_POINTS = { founder: 8, publicFigure: 8, artist: 8 };
const pressPoints = (n) => (n >= 10 ? 12 : n >= 3 ? 8 : n >= 1 ? 4 : 0);

export function breakdown(e) {
  const audience = Math.min(30, e.followers ? 6 * Math.log10(e.followers + 1) : 0) + (e.verified ? 10 : 0) + (e.creator ? 3 : 0);
  const profile = (e.wiki ? 15 : 0) + pressPoints(e.press?.count || 0);
  const roles = (e.roles || []).map((r) => ROLE_POINTS[r] || 0);
  const position = (TITLE_POINTS[e.title] || 0) + (roles.length ? Math.max(...roles) : 0) + (e.author ? 5 : 0);
  const competition = Math.min(30, (e.competitions || []).reduce((t, c) => t + (COMPETITION_POINTS[c.key] || 0), 0));
  const other = Math.min(16, (e.other || []).reduce((t, k) => t + (OTHER_POINTS[k] || 0), 0));
  const parts = { audience, profile, position, competition, other };
  return { parts, total: Math.round(Object.values(parts).reduce((a, b) => a + b, 0)) };
}
const AXES = [
  ["audience", "Khán giả"],
  ["profile", "Hồ sơ công khai"],
  ["position", "Vị trí"],
  ["competition", "Thi cử"],
  ["other", "Khác"],
];
const CONFIDENCE = {
  admin: { label: "admin xác nhận", className: "text-emerald-600" },
  multi: { label: "khớp nhiều nguồn", className: "text-sky-600" },
  intro: { label: "theo tiểu sử của họ", className: "text-muted" },
  unconfirmed: { label: "cần admin xác nhận", className: "text-amber-600" },
};

const fmt = new Intl.NumberFormat("vi-VN");

export default function NotableFollowers() {
  const [secret, setSecret] = useState(() => localStorage.getItem(STORAGE_KEY) || "");
  const [visible] = useState(() => Boolean(secret) || new URLSearchParams(window.location.search).has("admin"));
  const [draft, setDraft] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [onlyUnconfirmed, setOnlyUnconfirmed] = useState(false);

  const load = useCallback(async (key) => {
    setError("");
    const res = await fetch("/api/admin/notable-followers", { headers: { Authorization: `Bearer ${key}` } });
    if (res.status === 401) {
      localStorage.removeItem(STORAGE_KEY);
      setSecret("");
      setData(null);
      setError("Sai mã admin.");
      return;
    }
    if (!res.ok) {
      setError(`Lỗi ${res.status}`);
      return;
    }
    setData(await res.json());
  }, []);

  useEffect(() => {
    if (secret) load(secret).catch(() => setError("Không tải được danh sách."));
  }, [secret, load]);

  if (!visible) return null;

  if (!secret) {
    return (
      <Card title="Người theo dõi đáng chú ý (riêng admin)">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            localStorage.setItem(STORAGE_KEY, draft);
            setSecret(draft);
            setDraft("");
          }}
        >
          <input
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Mã admin"
            autoComplete="current-password"
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-ink"
          />
          <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:bg-subtle">
            Mở
          </button>
        </form>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </Card>
    );
  }

  const rows = (data?.entries || [])
    .map((e) => ({ ...e, ...breakdown(e) }))
    .filter((e) => !onlyUnconfirmed || e.confidence === "unconfirmed")
    .sort((a, b) => b.total - a.total);
  const counts = (data?.entries || []).reduce((c, e) => ({ ...c, [e.confidence]: (c[e.confidence] || 0) + 1 }), {});

  return (
    <Card
      title="Người theo dõi đáng chú ý (riêng admin)"
      actions={
        <>
          <label className="flex items-center gap-1.5 text-xs text-muted">
            <input type="checkbox" checked={onlyUnconfirmed} onChange={(e) => setOnlyUnconfirmed(e.target.checked)} />
            Chỉ mục cần xác nhận ({counts.unconfirmed || 0})
          </label>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(STORAGE_KEY);
              setSecret("");
              setData(null);
            }}
            className="text-xs text-muted hover:text-ink"
          >
            Khoá
          </button>
        </>
      }
    >
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Đang tải…</p>}
      {data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 pr-2 font-semibold">#</th>
                  <th className="px-2 py-2 font-semibold">Người</th>
                  <th className="px-2 py-2 font-semibold">Vai trò / đơn vị</th>
                  <th className="px-2 py-2 font-semibold">Thành tích</th>
                  <th className="px-2 py-2 text-right font-semibold">Người theo dõi</th>
                  <th className="px-2 py-2 text-right font-semibold">Điểm</th>
                  <th className="px-2 py-2 font-semibold">Độ tin cậy</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e, i) => (
                  <tr key={e.url || e.name} className="border-b border-line/60 align-top">
                    <td className="py-2 pr-2 tabular-nums text-muted">{i + 1}</td>
                    <td className="px-2 py-2">
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-medium text-ink hover:text-accent">
                        {[e.honorific, e.name].filter(Boolean).join(" ")}
                      </a>
                      {e.platforms?.length > 0 && <p className="text-[11px] text-faint">{e.platforms.join(", ")}</p>}
                    </td>
                    <td className="px-2 py-2 text-body">
                      {e.role}
                      {e.affiliation && <span className="text-muted"> · {e.affiliation}</span>}
                    </td>
                    <td className="px-2 py-2 text-body">
                      <ul className="space-y-0.5">
                        {(e.competitions || []).map((c) => (
                          <li key={c.label}>{c.label}</li>
                        ))}
                        {e.wiki && (
                          <li>
                            <a href={e.wiki} target="_blank" rel="noopener noreferrer" className="underline hover:text-accent">
                              Wikipedia
                            </a>
                          </li>
                        )}
                        {e.press?.count > 0 && <li>{e.press.count} bài báo tìm được</li>}
                        {(e.achievements || []).map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                      {e.sources?.length > 0 && (
                        <p className="mt-1 text-[11px] text-faint">
                          Nguồn:{" "}
                          {e.sources.map((s, k) => (
                            <span key={s.url || s.label}>
                              {k > 0 && ", "}
                              {s.url ? (
                                <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
                                  {s.label}
                                </a>
                              ) : (
                                s.label
                              )}
                            </span>
                          ))}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-body">
                      {e.followers ? fmt.format(e.followers) : "–"}
                      {e.followersKind && <p className="text-[11px] text-faint">{e.followersKind}</p>}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      <span className="font-semibold text-ink">{e.total}</span>
                      <p className="whitespace-nowrap text-[11px] text-faint">
                        {AXES.filter(([k]) => e.parts[k] > 0)
                          .map(([k, label]) => `${label} ${Math.round(e.parts[k])}`)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className={`px-2 py-2 text-xs ${CONFIDENCE[e.confidence]?.className || ""}`}>
                      {CONFIDENCE[e.confidence]?.label || e.confidence}
                      {e.note && <p className="mt-0.5 text-[11px] text-faint">{e.note}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-faint">
            Điểm = Khán giả (6 × log10(1 + người theo dõi/bạn bè), tối đa 30; tích xanh +10; chế độ chuyên nghiệp +3)
            + Hồ sơ công khai (trang Wikipedia +15; bài báo về họ: 1–2 bài +4, 3–9 +8, 10+ +12) + Vị trí (GS 25, PGS 20,
            TSKH 15, TS 10; giảng viên/nhà nghiên cứu 10, lãnh đạo viện/đơn vị 8, hiệu trưởng 8, giáo viên/nhà báo/người làm
            nội dung giáo dục 6; tác giả sách +5) + Thi cử, chỉ khi tiểu sử khớp (IMO HCV 20, HCB 16, HCĐ 12, bằng khen 8; VMO
            nhất 8, nhì 5; chung kết Olympia 8; tối đa 30) + Khác (sáng lập/doanh nhân, người của công chúng, nghệ sĩ: 8 mỗi
            mục, tối đa 16).{" "}
            {counts.admin || 0} admin xác nhận · {counts.multi || 0} khớp nhiều nguồn · {counts.intro || 0} theo tiểu sử ·{" "}
            {counts.unconfirmed || 0} cần xác nhận.
            {data.meta?.updatedAt && ` Cập nhật ${new Date(data.meta.updatedAt).toLocaleString("vi-VN")}.`}
            {data.meta?.coverage && ` ${data.meta.coverage}`}
          </p>
        </>
      )}
    </Card>
  );
}
