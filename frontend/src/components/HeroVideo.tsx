"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

// Background video of the home hero: the client's "Video Oficina Horiz"
// (also on their YouTube channel as nRGhFh7dVLg), self-hosted as a silent
// 1080p H.264 MP4 (~8.6MB, faststart). Re-encode from the original with:
//   ffmpeg -i "Video Oficina Horiz.mp4" -an -vf scale=w=1920:h=1080:flags=lanczos
//     -c:v libx264 -preset slower -crf 30 -maxrate 1200k -bufsize 2400k
//     -profile:v high -level 4.1 -pix_fmt yuv420p -g 60 -keyint_min 60
//     -sc_threshold 0 -movflags +faststart hero-YYYY-MM.mp4
// and give the new file a new name: it is served with an immutable
// one-year cache (next.config.ts). The poster is the video's first frame,
// so the poster→video cross-fade has no visible jump; regenerate it too.
//
// Why not the YouTube embed this replaced (2026-12-28): YouTube shows its own
// title/logo/pause overlay for ~4.5s after playback starts, with no way to
// turn it off, so the video could never appear sooner than ~6s. The client
// asked for ~2s. A native <video> has no overlay and can be revealed as soon
// as it is actually playing. It also autoplays on iPad, which an iframe
// never did. (The 2026-08 self-hosted attempt hurt Lighthouse with a 25MB
// file and a slow server; the file is a third of that now and the server's
// throughput was fixed with BBR on 2026-12-25.)
//
// Started as early as possible without competing with the LCP poster: an
// inline script rendered right after the <video> runs while the HTML is
// still being parsed and starts the download as soon as the poster has
// loaded (or immediately if it already has), instead of waiting for
// hydration. The effect below is the fallback for client-side navigation to
// the home, where an inline script never runs. Below the `md` breakpoint the
// video never gets a `src` (and is display:none): mobile stays on the poster
// to save data. React never manages `src` (it isn't a prop), so hydration
// leaves the script's value alone.
//
// `.muted` is set as a property before play(): React doesn't render/sync
// the `muted` attribute reliably, and Safari checks the property at play
// time. A rejected play() (autoplay blocked, Low Power Mode…) just leaves
// the poster in place — the reveal only happens once frames are advancing.
//
// The poster (a separate element on top) is faded, never the <video>
// itself, and only after playback has really advanced: an opacity change on
// the video at the instant playback starts can leave Safari showing a layer
// that never paints.
const VIDEO_SRC = "/hero-video/hero-2026-12.mp4";
const VIDEO_ID = "hero-video";
const POSTER_ID = "hero-video-poster";
const DESKTOP_QUERY = "(min-width: 768px)";
// Don't wait forever for the poster if it is slow or fails.
const POSTER_WAIT_MS = 1500;
// Reveal once this much has played: proves frames are being painted.
const REVEAL_AFTER_S = 0.1;

const EARLY_START_SCRIPT = `(function(){try{
if(!matchMedia(${JSON.stringify(DESKTOP_QUERY)}).matches)return;
var v=document.getElementById(${JSON.stringify(VIDEO_ID)}),p=document.getElementById(${JSON.stringify(POSTER_ID)});
if(!v)return;
function go(){if(v.getAttribute("src"))return;v.muted=true;v.setAttribute("src",${JSON.stringify(VIDEO_SRC)});var r=v.play();if(r&&r.catch)r.catch(function(){})}
if(!p||p.complete)go();else{p.addEventListener("load",go);p.addEventListener("error",go);setTimeout(go,${POSTER_WAIT_MS})}
}catch(e){}})()`.replace(/\n/g, "");

export default function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [revealVideo, setRevealVideo] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !window.matchMedia(DESKTOP_QUERY).matches) return;

    // Already started by EARLY_START_SCRIPT on a full page load.
    if (!video.getAttribute("src")) {
      video.muted = true;
      video.setAttribute("src", VIDEO_SRC);
      video.play().catch(() => {});
    }

    function check() {
      if (video && !video.paused && video.currentTime >= REVEAL_AFTER_S) {
        setRevealVideo(true);
        video.removeEventListener("timeupdate", check);
      }
    }

    video.addEventListener("timeupdate", check);
    check();
    return () => video.removeEventListener("timeupdate", check);
  }, []);

  return (
    <div className="relative h-[60vh] w-full overflow-hidden bg-brand-gray">
      {/* LCP element: local, optimized, always painted first, on top (z-10)
          of the video. Once the video is really playing it cross-fades out
          over it instead of cutting. */}
      <Image
        id={POSTER_ID}
        src="/hero-video/hero-video-poster.webp"
        alt=""
        fill
        priority
        fetchPriority="high"
        className={`pointer-events-none z-10 object-cover transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${revealVideo ? "opacity-0" : ""}`}
        sizes="100vw"
      />
      <video
        ref={videoRef}
        id={VIDEO_ID}
        className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover md:block"
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        aria-hidden="true"
        tabIndex={-1}
        suppressHydrationWarning
      />
      <script dangerouslySetInnerHTML={{ __html: EARLY_START_SCRIPT }} />
    </div>
  );
}
