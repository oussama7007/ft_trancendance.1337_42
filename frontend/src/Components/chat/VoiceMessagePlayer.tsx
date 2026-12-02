import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Mic, Pause, Play } from "lucide-react";
import type { ChatTranslations } from "../../translations";
import { fmt, formatDuration } from "./chatUtils";

const BAR_COUNT = 40;
const SPEEDS = [1, 1.5, 2] as const;

// Waveforms already computed, so scrolling the chat does not decode the same file again.
const waveformCache = new Map<string, number[]>();

// Only one voice message plays at a time, like in messaging apps.
let playingNow: HTMLAudioElement | null = null;

// Placeholder shape used until the real waveform is ready (or if decoding fails).
function fallbackWaveform(seed: number): number[] {
  let value = seed * 9301 + 49297;
  return Array.from({ length: BAR_COUNT }, () => {
    value = (value * 9301 + 49297) % 233280;
    return 0.25 + (value / 233280) * 0.6;
  });
}

// Real waveform: loudness of the recording in BAR_COUNT slices.
// OfflineAudioContext only decodes (it never plays), so the browser does not need a user click first.
async function computeWaveform(src: string): Promise<{ bars: number[]; duration: number }> {
  const response = await fetch(src, { credentials: "include" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await response.arrayBuffer());
  const data = audio.getChannelData(0);
  const slice = Math.max(1, Math.floor(data.length / BAR_COUNT));
  const levels = Array.from({ length: BAR_COUNT }, (_, bar) => {
    let sum = 0;
    for (let i = bar * slice; i < Math.min(data.length, (bar + 1) * slice); i++) sum += data[i] * data[i];
    return Math.sqrt(sum / slice);
  });
  const loudest = Math.max(...levels, 0.0001);
  // Square root = closer to how loud it sounds, so quiet parts of a voice stay visible.
  return { bars: levels.map((level) => 0.14 + Math.sqrt(level / loudest) * 0.86), duration: audio.duration };
}

interface VoiceMessagePlayerProps {
  src: string;
  messageId: number;
  durationHint: number | null;
  isMine: boolean;
  t: ChatTranslations;
}

export default function VoiceMessagePlayer({ src, messageId, durationHint, isMine, t }: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [bars, setBars] = useState<number[]>(() => waveformCache.get(src) ?? fallbackWaveform(messageId));
  const [decodedDuration, setDecodedDuration] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  // Recorded WebM files often have no duration in their header, so prefer the decoded one, then the server's.
  const duration = decodedDuration ?? (durationHint && durationHint > 0 ? durationHint : 0);
  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  useEffect(() => {
    if (waveformCache.has(src)) return;
    let cancelled = false;
    computeWaveform(src)
      .then(({ bars: real, duration: seconds }) => {
        waveformCache.set(src, real);
        if (cancelled) return;
        setBars(real);
        if (Number.isFinite(seconds) && seconds > 0) setDecodedDuration(seconds);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [src]);

  const stopTicking = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  // Moves the progress smoothly while playing (timeupdate only fires about 4 times per second).
  const startTicking = useCallback(() => {
    stopTicking();
    const loop = () => {
      const audio = audioRef.current;
      if (audio) setCurrent(audio.currentTime);
      frameRef.current = requestAnimationFrame(loop);
    };
    frameRef.current = requestAnimationFrame(loop);
  }, [stopTicking]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      stopTicking();
      if (audio && playingNow === audio) {
        audio.pause();
        playingNow = null;
      }
    };
  }, [stopTicking]);

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (playingNow && playingNow !== audio) playingNow.pause();
    playingNow = audio;
    audio.playbackRate = speed;
    try {
      await audio.play();
    } catch {
      setPlaying(false);
    }
  }

  function seekTo(fraction: number) {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const time = Math.max(0, Math.min(1, fraction)) * duration;
    audio.currentTime = time;
    setCurrent(time);
  }

  function fractionFromPointer(event: PointerEvent<HTMLDivElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const fromStart = rtl ? rect.right - event.clientX : event.clientX - rect.left;
    return fromStart / rect.width;
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    seekTo(fractionFromPointer(event));
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) seekTo(fractionFromPointer(event));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (duration <= 0) return;
    const step = 5 / duration;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    if (event.key === forward || event.key === "ArrowUp") seekTo(progress + step);
    else if (event.key === backward || event.key === "ArrowDown") seekTo(progress - step);
    else if (event.key === "Home") seekTo(0);
    else if (event.key === "End") seekTo(1);
    else if (event.key === " " || event.key === "Enter") void togglePlay();
    else return;
    event.preventDefault();
  }

  function changeSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  const playedBar = isMine ? "bg-white" : "bg-[var(--color-accent)]";
  const restBar = isMine ? "bg-white/40" : "bg-[var(--color-border)]";
  const shownTime = playing || current > 0 ? current : duration;
  const label = playing ? t.pause : t.play;

  return (
    <div className="flex w-64 max-w-full min-w-0 items-center gap-3 py-1 sm:w-72">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => {
          setPlaying(true);
          startTicking();
        }}
        onPause={() => {
          setPlaying(false);
          stopTicking();
          if (audioRef.current) setCurrent(audioRef.current.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          stopTicking();
          setCurrent(0);
          if (audioRef.current) audioRef.current.currentTime = 0;
          if (playingNow === audioRef.current) playingNow = null;
        }}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={`${label} · ${t.voiceMessage}`}
        title={label}
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition active:scale-95 ${
          isMine
            ? "bg-white text-[var(--color-accent)] hover:bg-white/90"
            : "bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-dark)]"
        }`}
      >
        {playing ? <Pause size={18} className="fill-current" /> : <Play size={18} className="translate-x-px fill-current" />}
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -end-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full ring-2 ${
            isMine ? "bg-[var(--color-accent-dark)] text-white ring-[var(--color-accent)]" : "bg-white text-[var(--color-accent)] ring-[var(--color-surface)]"
          }`}
        >
          <Mic size={10} />
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label={t.voiceMessage}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={fmt(t.voicePosition, { current: formatDuration(current), total: formatDuration(duration) })}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onKeyDown={handleKeyDown}
          className={`flex h-8 cursor-pointer touch-none items-center gap-[2px] rounded outline-none focus-visible:ring-2 ${
            isMine ? "focus-visible:ring-white/70" : "focus-visible:ring-[var(--color-accent)]/40"
          }`}
        >
          {bars.map((height, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`min-w-[2px] flex-1 rounded-full transition-colors duration-150 ${
                (index + 0.5) / bars.length <= progress ? playedBar : restBar
              }`}
              style={{ height: `${Math.round(height * 100)}%` }}
            />
          ))}
        </div>

        <div className={`mt-1 flex items-center justify-between text-[11px] leading-none ${isMine ? "text-white/80" : "text-[var(--color-muted)]"}`}>
          <span dir="ltr" className="tabular-nums">{formatDuration(shownTime)}</span>
          <button
            type="button"
            onClick={changeSpeed}
            aria-label={fmt(t.playbackSpeed, { speed: `${speed}×` })}
            title={fmt(t.playbackSpeed, { speed: `${speed}×` })}
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums transition ${
              isMine ? "bg-white/20 text-white hover:bg-white/30" : "bg-[var(--color-background)] text-[var(--color-text)] hover:bg-[var(--color-border)]"
            }`}
          >
            <span dir="ltr">{speed}×</span>
          </button>
        </div>
      </div>
    </div>
  );
}
