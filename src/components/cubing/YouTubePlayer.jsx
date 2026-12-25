import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlay } from "@fortawesome/free-solid-svg-icons";

// Click-to-play YouTube embed: shows the thumbnail first (no iframe, so a page with many videos
// stays light), then swaps in the real player in place. `start` is in seconds; `autoPlay` skips
// the thumbnail (used when the user picked a moment, which is already a click).
export default function YouTubePlayer({ id, title, start = 0, vertical = false, autoPlay = false }) {
  const [playing, setPlaying] = useState(autoPlay);
  const params = new URLSearchParams({ autoplay: "1", rel: "0", playsinline: "1", ...(start ? { start: String(Math.floor(start)) } : {}) });

  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-black ${vertical ? "aspect-[9/16]" : "aspect-video"}`}>
      {playing ? (
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${id}?${params}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0" aria-label={`Play: ${title}`}>
          <img
            src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover opacity-90 transition group-hover:scale-[1.02] group-hover:opacity-100"
          />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600/90 text-white shadow-lg transition group-hover:scale-110">
              <FontAwesomeIcon icon={faPlay} className="ml-1 h-5 w-5" />
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
