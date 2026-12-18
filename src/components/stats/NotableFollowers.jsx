import { useCallback, useEffect, useState } from "react";
import { Card } from "./Card";

// Private card: notable people who follow the channel. The list is served only by
// /api/admin/notable-followers with the admin secret, so nothing about them ships in the bundle.
// The card itself appears only for the admin: after ?admin is added to the URL once, or while a
// secret is saved in this browser.
const STORAGE_KEY = "giaima-admin-secret";

const TITLE_POINTS = { GS: 40, "GS.TSKH": 40, PGS: 30, "PGS.TS": 30, TSKH: 20, TS: 15 };
const IMO_POINTS = { G: 30, S: 24, B: 18, HM: 12, P: 10 };
const VMO_POINTS = { nhat: 10, nhi: 6, tst: 8 };
const ROLE_POINTS = { professor: 10, teacher: 6 };
const CONFIDENCE = {
  admin: { label: "admin xác nhận", className: "text-emerald-600" },
  multi: { label: "khớp nhiều nguồn", className: "text-sky-600" },
  unconfirmed: { label: "cần admin xác nhận", className: "text-amber-600" },
};
const IMO_LABEL = { G: "HCV", S: "HCB", B: "HCĐ", HM: "Bằng khen", P: "Dự thi" };

export function score(e) {
  const title = TITLE_POINTS[e.title] || 0;
  const imo = e.imo ? IMO_POINTS[e.imo.award] || 0 : 0;
  const vmo = VMO_POINTS[e.vmo] || 0;
  const followers = e.followers ? 5 * Math.log10(e.followers + 1) : 0;
  const role = ROLE_POINTS[e.roleTier] || 0;
  return Math.round(title + imo + vmo + followers + role);
}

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
    .map((e) => ({ ...e, score: score(e) }))
    .filter((e) => !onlyUnconfirmed || e.confidence === "unconfirmed")
    .sort((a, b) => b.score - a.score);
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
            <table className="w-full min-w-[52rem] text-sm">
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
                        {e.imo && (
                          <li>
                            IMO {e.imo.year} {IMO_LABEL[e.imo.award] || e.imo.award}
                          </li>
                        )}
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
                    <td className="px-2 py-2 text-right font-semibold tabular-nums text-ink">{e.score}</td>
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
            Điểm = học hàm (GS 40, PGS 30, TSKH 20, TS 15) + IMO (HCV 30, HCB 24, HCĐ 18, bằng khen 12, dự thi 10) + VMO/TST
            (giải nhất 10, đội tuyển 8, giải nhì 6) + 5 × log10(1 + người theo dõi/bạn bè trên trang của họ) + vai trò (giảng
            viên/nhà nghiên cứu 10, giáo viên 6). {counts.admin || 0} admin xác nhận · {counts.multi || 0} khớp nhiều nguồn ·{" "}
            {counts.unconfirmed || 0} cần xác nhận.
            {data.meta?.updatedAt && ` Cập nhật ${new Date(data.meta.updatedAt).toLocaleString("vi-VN")}.`}
            {data.meta?.coverage && ` ${data.meta.coverage}`}
          </p>
        </>
      )}
    </Card>
  );
}
