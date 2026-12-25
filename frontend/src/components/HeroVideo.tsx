"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

// Background video hosted on the client's YouTube channel
// (youtube.com/watch?v=nRGhFh7dVLg, replaced 2026-12-21 — the previous one,
// 3h3KXkEyxts, showed a sold property). The poster below is that video's
// first frame, so the poster→video reveal has no visible jump; regenerate it
// whenever the video changes. Back to a YouTube iframe embed —
// self-hosting the MP4 (a prior version of this component) measurably hurt
// Lighthouse performance (decoding/playing a 25MB local file showed up as
// real main-thread cost); YouTube's own player/CDN handles this far more
// cheaply. Known tradeoff, accepted deliberately: iOS Safari has a hard
// platform rule blocking autoplay for *any* video inside an <iframe>, muted
// or not, so on iOS the hero silently stays on the static poster instead of
// playing — there is no reliable native-video-in-iframe workaround for that.
//
// `pointer-events-none` on the iframe means nothing on it is ever clickable
// — no play/pause/seek control is reachable, regardless of whether autoplay
// succeeded — on top of the URL params below already hiding YouTube's own
// UI chrome. On top of that: YouTube's player shows its own title + logo +
// prev/pause/next overlay when playback starts, controls=0 or not, and no
// URL parameter suppresses it. It auto-hides a fixed time after playback
// *actually starts*: measured 2026-12-21 with 250ms CDP screenshot series,
// consistently gone 4.0–4.3s after the player reported PLAYING, whatever
// the load time before it. So our poster stays on top of the (already
// playing) iframe until CHROME_HIDE_MS after the player's own PLAYING
// event — not a fixed delay from mount, which both wasted time on fast
// loads and could reveal the overlay on slow ones. If PLAYING never
// arrives (autoplay blocked, player error) the poster simply stays.
//
// The PLAYING event comes through YouTube's iframe postMessage protocol
// (`enablejsapi=1`), driven directly instead of loading their
// iframe_api script: announce ourselves with a "listening" message and the
// player then pushes `infoDelivery`/`onStateChange` messages with its state.
//
// Started as early as possible, because every millisecond before PLAYING
// is added to the ~4.5s overlay wait above: an inline script rendered right
// after the iframe sets its `src` while the HTML is still being parsed, so
// YouTube starts loading in parallel with our own JS/CSS/poster instead of
// after hydration or the window "load" event (on production those arrive
// ~2s after navigation — our server is slow per connection, YouTube's CDN
// isn't, so this costs our own resources nothing measurable). The effect
// below is the fallback for client-side navigation to the home, where an
// inline script never runs. Below the `md` breakpoint the iframe never gets
// a `src` (and is display:none): mobile stays on the poster permanently to
// save data and sidestep mobile autoplay quirks. React never manages `src`
// itself (it isn't a prop), so hydration leaves the script's value alone.
const YOUTUBE_ORIGIN = "https://www.youtube-nocookie.com";
const YOUTUBE_ID = "nRGhFh7dVLg";
const IFRAME_ID = "hero-video-iframe";
const DESKTOP_QUERY = "(min-width: 768px)";

// Everything but the page origin, which only the browser knows.
const YOUTUBE_SRC_PREFIX =
  `${YOUTUBE_ORIGIN}/embed/${YOUTUBE_ID}` +
  `?autoplay=1&mute=1&loop=1&playlist=${YOUTUBE_ID}` +
  "&controls=0&showinfo=0&rel=0&iv_load_policy=3&modestbranding=1&disablekb=1&fs=0&playsinline=1" +
  "&enablejsapi=1&origin=";

const EARLY_MOUNT_SCRIPT =
  `(function(){try{if(!matchMedia(${JSON.stringify(DESKTOP_QUERY)}).matches)return;` +
  `var f=document.getElementById(${JSON.stringify(IFRAME_ID)});` +
  `if(f&&!f.getAttribute("src"))f.setAttribute("src",${JSON.stringify(YOUTUBE_SRC_PREFIX)}+encodeURIComponent(location.origin))}catch(e){}})()`;

const YT_PLAYING = 1;
// Measured 2026-12-25 (6 runs, title-text pixel detection at ~200ms
// resolution): overlay fully visible until 3.9–4.16s after PLAYING, gone by
// 4.1–4.38s; YouTube fades it out in ~0.1s. The rest is margin — and the
// poster's own fade starts slowly, so it still covers the first instants.
const CHROME_HIDE_MS = 4500;
// The player ignores "listening" until its own API is up, so keep
// announcing (as YouTube's own iframe_api does) until it answers.
const LISTEN_RETRY_MS = 250;
const LISTEN_GIVE_UP_MS = 15000;

type PlayerInfo = { state: number; currentTime?: number };

function playerInfoOf(data: unknown): PlayerInfo | undefined {
  if (typeof data !== "string") return undefined;
  let msg: { event?: string; info?: unknown };
  try {
    msg = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (msg.event === "onStateChange" && typeof msg.info === "number") {
    return { state: msg.info };
  }
  if (
    (msg.event === "infoDelivery" || msg.event === "initialDelivery") &&
    msg.info &&
    typeof msg.info === "object" &&
    "playerState" in msg.info &&
    typeof msg.info.playerState === "number"
  ) {
    const currentTime =
      "currentTime" in msg.info && typeof msg.info.currentTime === "number"
        ? msg.info.currentTime
        : undefined;
    return { state: msg.info.playerState, currentTime };
  }
  return undefined;
}

export default function HeroVideo() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [revealVideo, setRevealVideo] = useState(false);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !window.matchMedia(DESKTOP_QUERY).matches) return;

    // Already set by EARLY_MOUNT_SCRIPT on a full page load.
    if (!iframe.getAttribute("src")) {
      iframe.setAttribute(
        "src",
        YOUTUBE_SRC_PREFIX + encodeURIComponent(window.location.origin),
      );
    }

    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    let answered = false;
    const startedAt = Date.now();

    function announce() {
      iframe?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
        YOUTUBE_ORIGIN,
      );
    }

    const listenTimer = setInterval(() => {
      if (answered || Date.now() - startedAt > LISTEN_GIVE_UP_MS) {
        clearInterval(listenTimer);
      } else {
        announce();
      }
    }, LISTEN_RETRY_MS);

    function onMessage(event: MessageEvent) {
      if (
        event.origin !== YOUTUBE_ORIGIN ||
        event.source !== iframe?.contentWindow
      ) {
        return;
      }
      answered = true;
      const info = playerInfoOf(event.data);
      if (revealTimer !== undefined || info?.state !== YT_PLAYING) return;
      // The video may have started before we were listening (it is
      // mounted before hydration): the overlay's clock started with
      // playback, so only wait for what is left of it.
      const alreadyPlayedMs = (info.currentTime ?? 0) * 1000;
      revealTimer = setTimeout(
        () => setRevealVideo(true),
        Math.max(0, CHROME_HIDE_MS - alreadyPlayedMs),
      );
    }

    window.addEventListener("message", onMessage);
    announce();
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(listenTimer);
      clearTimeout(revealTimer);
    };
  }, []);

  return (
    <div className="relative h-[60vh] w-full overflow-hidden bg-brand-gray">
      {/* LCP element: local, optimized, always painted first. Always on top
          (z-10) of the iframe; CHROME_HIDE_MS after the player reports
          PLAYING (overlay already gone — see comment above) it cross-fades
          out over the playing video instead of cutting to it. */}
      <Image
        src="/hero-video/hero-video-poster.webp"
        alt=""
        fill
        priority
        fetchPriority="high"
        className={`pointer-events-none z-10 object-cover transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${revealVideo ? "opacity-0" : ""}`}
        sizes="100vw"
      />
      <iframe
        ref={iframeRef}
        id={IFRAME_ID}
        className="pointer-events-none absolute left-1/2 top-1/2 hidden h-[56.25vw] min-h-[60vh] w-[100vw] min-w-[106.7vh] -translate-x-1/2 -translate-y-1/2 md:block"
        title=""
        aria-hidden="true"
        tabIndex={-1}
        allow="autoplay; encrypted-media"
        suppressHydrationWarning
      />
      <script dangerouslySetInnerHTML={{ __html: EARLY_MOUNT_SCRIPT }} />
    </div>
  );
}
