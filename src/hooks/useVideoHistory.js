import { useEffect, useState } from "react";

// Daily per-video readings for one group's items from /api/video-history.
// undefined while loading, null if unavailable, else [{ date, tiktok: { <id>: [...], at, source? } }].
export default function useVideoHistory(items) {
  const ids = (items || []).map((it) => `${it.platform}:${it.id}`).join(",");
  const [days, setDays] = useState();

  useEffect(() => {
    if (!ids) return undefined;
    const controller = new AbortController();
    setDays(undefined);
    fetch(`/api/video-history?ids=${encodeURIComponent(ids)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setDays(data?.days || null))
      .catch((err) => {
        if (err.name !== "AbortError") setDays(null);
      });
    return () => controller.abort();
  }, [ids]);

  return days;
}
