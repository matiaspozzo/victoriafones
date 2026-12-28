"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

// Background video of the home hero: the client's "Video Oficina Horiz"
// (also on their YouTube channel as nRGhFh7dVLg), self-hosted, silent, 1080p,
// faststart, in three encodes of which the browser gets the first it can
// play (VIDEO_SOURCES). The footage (waves, sand) is very costly to
// compress, so the efficient codecs are what keep the quality up:
//   AV1  ~19MB, SSIM 0.965 — Chrome, Edge, Firefox, Safari on M3+ Macs
//   HEVC ~24MB, SSIM 0.966 — Safari on every other Mac / iPad
//   H.264 ~8.6MB, SSIM 0.911 — last resort only (visibly soft; the client
//     flagged it when it was the only version)
// Made from the original via a 2560x1440 ProRes intermediate
// (ffmpeg -i original -an -vf scale=w=2560:h=1440:flags=lanczos
//  -c:v prores_videotoolbox -profile:v 0 mezz.mov), then each with
// -an -pix_fmt yuv420p -g 60 -movflags +faststart and
//   AV1:  -vf scale=1920:1080:flags=lanczos -c:v libsvtav1 -preset 5
//         -crf 40 -svtav1-params tune=0:mbr=4000
//   HEVC: -vf scale=1920:1080:flags=lanczos -c:v libx265 -preset slow
//         -crf 24 -tag:v hvc1 -x265-params keyint=60:min-keyint=60:vbv-maxrate=3500:vbv-bufsize=7000
//   H.264: -vf scale=w=1920:h=1080:flags=lanczos -c:v libx264 -preset slower
//         -crf 30 -maxrate 1200k -bufsize 2400k -profile:v high -level 4.1
// Give new files a new name: they are served with an immutable one-year
// cache (next.config.ts). The poster is the video's first frame, so the
// poster→video cross-fade has no visible jump; regenerate it too.
//
// Why not the YouTube embed this replaced (2026-12-28): YouTube shows its own
// title/logo/pause overlay for ~4.5s after playback starts, with no way to
// turn it off, so the video could never appear sooner than ~6s. The client
// asked for ~2s. A native <video> has no overlay and can be revealed as soon
// as it is actually playing. It also autoplays on iPad, which an iframe
// never did. (The 2026-08 self-hosted attempt hurt Lighthouse with a 25MB
// H.264 file and a slow server; the server's throughput was fixed with BBR
// on 2026-12-25, and the large files now start playing progressively.)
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
// [type for canPlayType, url], best first.
const VIDEO_SOURCES: [string, string][] = [
  ['video/mp4; codecs="av01.0.08M.08"', "/hero-video/hero-2026-12-av1.mp4"],
  ['video/mp4; codecs="hvc1.1.6.L120.90"', "/hero-video/hero-2026-12-hevc.mp4"],
  ['video/mp4; codecs="avc1.640029"', "/hero-video/hero-2026-12.mp4"],
];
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
function go(){if(v.getAttribute("src"))return;var S=${JSON.stringify(VIDEO_SOURCES)},u=S[S.length-1][1];for(var i=0;i<S.length;i++){if(v.canPlayType(S[i][0])){u=S[i][1];break}}v.muted=true;v.setAttribute("src",u);var r=v.play();if(r&&r.catch)r.catch(function(){})}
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
      const [, url] =
        VIDEO_SOURCES.find(([type]) => video.canPlayType(type)) ??
        VIDEO_SOURCES[VIDEO_SOURCES.length - 1];
      video.setAttribute("src", url);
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
