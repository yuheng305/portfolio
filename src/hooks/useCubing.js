import { useEffect, useState } from "react";
import { WCA_ID, VIDEO_GROUPS, VIDEO_INCLUDE, VIDEO_EXCLUDE, fallbackVideos } from "../data/cubing";

const WCA_API = "https://www.worldcubeassociation.org/api/v0/persons";

// Live WCA profile: { person, records, medals, competitions: [{ id, name, date, city, results }] }.
// The WCA API sends CORS headers, so the browser calls it directly. null until loaded, false on error.
export function useWca() {
  const [data, setData] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const get = (path) => fetch(`${WCA_API}/${WCA_ID}${path}`, { signal: controller.signal }).then((r) => {
      if (!r.ok) throw new Error(`WCA ${r.status}`);
      return r.json();
    });
    Promise.all([get(""), get("/results"), get("/competitions")])
      .then(([profile, results, comps]) => {
        const competitions = comps
          .map((c) => ({ id: c.id, name: c.name, date: c.start_date, city: c.city, url: c.url, results: results.filter((r) => r.competition_id === c.id) }))
          .sort((a, b) => a.date.localeCompare(b.date));
        setData({
          person: profile.person,
          records: profile.personal_records,
          medals: profile.medals,
          competitionCount: profile.competition_count,
          competitions,
        });
      })
      .catch((err) => {
        if (err.name !== "AbortError") setData(false);
      });
    return () => controller.abort();
  }, []);
  return data;
}

export const videoGroup = (title) => VIDEO_GROUPS.find((g) => g.test.test(title))?.key;

// Cubing uploads of the personal channel, newest first, each tagged with its group.
export function useCubingVideos() {
  const [videos, setVideos] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const pick = (list) =>
      list
        .filter((v) => !VIDEO_EXCLUDE.includes(v.id) && (VIDEO_INCLUDE.includes(v.id) || videoGroup(v.title)))
        .map((v) => ({ ...v, group: videoGroup(v.title) || "home" }));
    fetch("/api/cubing-videos", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then((d) => setVideos(pick(d.videos)))
      .catch((err) => {
        if (err.name !== "AbortError") setVideos(pick(fallbackVideos));
      });
    return () => controller.abort();
  }, []);
  return videos;
}
