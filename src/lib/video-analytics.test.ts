import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installVideoAnalytics, PAUSE_SETTLE_MS } from "./video-analytics";

type Playback = { currentTime: number; duration: number; paused: boolean; ended: boolean; seeking: boolean };

function makeVideo(src = "https://media.example.com/2026/clip.mp4?v=2") {
  const video = document.createElement("video");
  video.src = src;
  const playback: Playback = { currentTime: 0, duration: 100, paused: true, ended: false, seeking: false };
  for (const key of Object.keys(playback) as (keyof Playback)[]) {
    Object.defineProperty(video, key, { get: () => playback[key], configurable: true });
  }
  document.body.append(video);
  const fire = (type: string, patch: Partial<Playback> = {}) => {
    Object.assign(playback, patch);
    video.dispatchEvent(new Event(type)); // media events don't bubble
  };
  return { video, fire };
}

describe("installVideoAnalytics", () => {
  const track = vi.fn();
  let uninstall: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    track.mockReset();
    window.umami = { track };
    uninstall = installVideoAnalytics();
  });

  afterEach(() => {
    uninstall();
    document.body.innerHTML = "";
    delete window.umami;
    vi.useRealTimers();
  });

  const names = () => track.mock.calls.map(([name]) => name);

  it("reports play, pause, resume, progress and ended", () => {
    const { fire } = makeVideo();
    fire("play", { paused: false });
    fire("timeupdate", { currentTime: 30 });
    fire("pause", { paused: true });
    vi.advanceTimersByTime(PAUSE_SETTLE_MS);
    fire("play", { paused: false });
    fire("timeupdate", { currentTime: 80 });
    fire("pause", { paused: true, ended: true, currentTime: 100 });
    fire("ended");

    expect(names()).toEqual([
      "video-play",
      "video-progress",
      "video-pause",
      "video-resume",
      "video-progress",
      "video-progress",
      "video-ended",
    ]);
    expect(track.mock.calls[0][1]).toEqual({ video: "clip.mp4", page: "/", position: 0, percent: 0 });
    expect(track.mock.calls[2][1]).toMatchObject({ position: 30, percent: 30 });
    expect(track.mock.calls.slice(4, 6).map(([, data]) => data.milestone)).toEqual([50, 75]);
  });

  it("sends nothing for a scrub that pauses and plays again", () => {
    const { fire } = makeVideo();
    fire("play", { paused: false });
    fire("pause", { paused: true });
    fire("seeking", { seeking: true, currentTime: 40 });
    fire("play", { paused: false, seeking: false });
    vi.advanceTimersByTime(PAUSE_SETTLE_MS * 2);

    expect(names()).toEqual(["video-play"]);
  });

  it("counts watching again after the end as a new play", () => {
    const { fire } = makeVideo();
    fire("play", { paused: false });
    fire("ended", { paused: true, ended: true, currentTime: 100 });
    fire("play", { paused: false, ended: false, currentTime: 0 });

    expect(names()).toEqual(["video-play", "video-ended", "video-play"]);
  });

  it("ignores audio elements and stops after uninstall", () => {
    const audio = document.createElement("audio");
    document.body.append(audio);
    audio.dispatchEvent(new Event("play"));
    uninstall();
    makeVideo().fire("play", { paused: false });

    expect(track).not.toHaveBeenCalled();
  });
});
