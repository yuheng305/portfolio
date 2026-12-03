import { useMemo } from "react";
import groupVideos, { flattenItems } from "../components/stats/groupVideos";
import videoLinks from "../data/videoLinks";

// Cross-platform video groups (the same upload on TikTok, YouTube and Facebook) for live stats.
export default function useVideoGroups(stats) {
  return useMemo(() => (stats ? groupVideos(flattenItems(stats.platforms), videoLinks) : []), [stats]);
}
