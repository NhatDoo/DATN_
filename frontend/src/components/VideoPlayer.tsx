"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Volume2 } from "lucide-react";

export default function VideoPlayer({
  src,
  poster,
  onRetry,
  onProgress,
}: {
  src?: string;
  poster: string;
  onRetry?: () => void;
  onProgress?: (positionSec: number, watchedSeconds: number, durationSec: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onProgressRef = useRef(onProgress);
  const [error, setError] = useState(false);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    let hlsInstance: { destroy: () => void } | undefined;
    let cancelled = false;
    let lastPlaybackTime: number | null = null;
    let watchedSinceReport = 0;
    const reportWatchedTime = () => {
      const watchedSeconds = Math.floor(watchedSinceReport);
      if (watchedSeconds <= 0) return;
      watchedSinceReport -= watchedSeconds;
      onProgressRef.current?.(
        Math.floor(video.currentTime),
        watchedSeconds,
        Math.floor(video.duration),
      );
    };
    const onPlay = () => {
      lastPlaybackTime = video.currentTime;
    };
    const onTimeUpdate = () => {
      if (video.paused) return;
      const currentTime = video.currentTime;
      if (lastPlaybackTime !== null) {
        const elapsed = currentTime - lastPlaybackTime;
        if (elapsed > 0 && elapsed <= 1.5) watchedSinceReport += elapsed;
      }
      lastPlaybackTime = currentTime;
      if (watchedSinceReport >= 10) reportWatchedTime();
    };
    const onSeeking = () => {
      lastPlaybackTime = null;
    };
    const onSeeked = () => {
      lastPlaybackTime = video.currentTime;
    };
    const onPause = () => {
      reportWatchedTime();
      lastPlaybackTime = null;
    };
    const onEnded = () => {
      reportWatchedTime();
      lastPlaybackTime = null;
    };
    video.addEventListener("play", onPlay);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setError(true);
          return;
        }
        const hls = new Hls();
        hlsInstance = hls;
        hls.loadSource(src);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) setError(true);
        });
      });
    }

    return () => {
      cancelled = true;
      reportWatchedTime();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      hlsInstance?.destroy();
    };
  }, [src]);

  if (!src) {
    return (
      <div className="video-placeholder" style={{ backgroundImage: `linear-gradient(180deg, transparent, rgba(20,25,22,.55)), url("${poster}")` }}>
        <span className="player-play"><Play size={22} fill="currentColor" /></span>
        <span className="placeholder-caption"><Volume2 size={15} /> Nội dung video sẽ xuất hiện tại đây</span>
      </div>
    );
  }

  return (
    <div className="video-frame">
      {error ? <div className="video-error">Không thể phát video hoặc quyền phát đã hết hạn. {onRetry && <button type="button" onClick={onRetry}>Lấy lại quyền phát</button>}</div> : null}
      <video ref={videoRef} controls playsInline poster={poster} className="video-element" />
    </div>
  );
}