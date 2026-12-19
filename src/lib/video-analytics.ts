import { trackEvent, type UmamiEventData } from "@/lib/analytics";

/**
 * Sends `<video>` playback to analytics for every video on every page:
 *
 * - `video-play`: the first play, and a replay after the video ended
 * - `video-resume`: play after a pause
 * - `video-pause`
 * - `video-progress`: once each at 25%, 50% and 75% (`milestone`)
 * - `video-ended`
 *
 * Media events don't bubble, but they do pass through the capture phase, so
 * one listener on the document covers videos that MDX pages render later.
 *
 * Scrubbing the progress bar makes some browsers fire pause, then play. A
 * pause is only sent once the video has stayed paused for PAUSE_SETTLE_MS
 * with no seek, so a scrub sends nothing.
 */

export const PAUSE_SETTLE_MS = 400;
const MILESTONES = [25, 50, 75];

type VideoState = {
  started: boolean;
  paused: boolean;
  milestones: Set<number>;
  pendingPause?: ReturnType<typeof setTimeout>;
};

export function installVideoAnalytics(doc: Document = document): () => void {
  const states = new WeakMap<HTMLVideoElement, VideoState>();

  const stateOf = (video: HTMLVideoElement): VideoState => {
    let state = states.get(video);
    if (!state) {
      state = { started: false, paused: false, milestones: new Set() };
      states.set(video, state);
    }
    return state;
  };

  const send = (name: string, video: HTMLVideoElement, extra?: UmamiEventData) => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    trackEvent(name, {
      video: videoName(video),
      page: doc.location?.pathname ?? "",
      position: Math.round(video.currentTime),
      percent: duration > 0 ? Math.round((video.currentTime / duration) * 100) : 0,
      ...extra,
    });
  };

  const cancelPendingPause = (state: VideoState): boolean => {
    if (state.pendingPause === undefined) return false;
    clearTimeout(state.pendingPause);
    state.pendingPause = undefined;
    return true;
  };

  const onEvent = (event: Event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    const state = stateOf(video);

    switch (event.type) {
      case "play": {
        // a pause that never settled was a scrub: there is nothing to resume
        if (cancelPendingPause(state)) return;
        if (!state.started) {
          state.started = true;
          send("video-play", video);
        } else if (state.paused) {
          send("video-resume", video);
        }
        state.paused = false;
        return;
      }
      case "pause": {
        // the pause that comes with reaching the end is reported as ended
        if (video.ended || video.seeking) return;
        cancelPendingPause(state);
        state.pendingPause = setTimeout(() => {
          state.pendingPause = undefined;
          if (!video.paused || video.ended) return;
          state.paused = true;
          send("video-pause", video);
        }, PAUSE_SETTLE_MS);
        return;
      }
      case "seeking": {
        cancelPendingPause(state);
        return;
      }
      case "timeupdate": {
        const duration = video.duration;
        if (!state.started || !Number.isFinite(duration) || duration <= 0) return;
        const percent = (video.currentTime / duration) * 100;
        for (const milestone of MILESTONES) {
          if (percent >= milestone && !state.milestones.has(milestone)) {
            state.milestones.add(milestone);
            send("video-progress", video, { milestone });
          }
        }
        return;
      }
      case "ended": {
        cancelPendingPause(state);
        send("video-ended", video);
        // watching it again counts as a new play
        states.delete(video);
        return;
      }
    }
  };

  const types = ["play", "pause", "seeking", "timeupdate", "ended"];
  for (const type of types) doc.addEventListener(type, onEvent, true);
  return () => {
    for (const type of types) doc.removeEventListener(type, onEvent, true);
  };
}

/** The file name, without the path or query: `react-x11-intro.mp4`. */
function videoName(video: HTMLVideoElement): string {
  const src = video.currentSrc || video.src || video.querySelector("source")?.src || "";
  try {
    return new URL(src, "http://localhost").pathname.split("/").pop() || src;
  } catch {
    return src;
  }
}
