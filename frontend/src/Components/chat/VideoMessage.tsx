import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Download, FileVideo, Play, Video, X } from "lucide-react";
import type { ChatTranslations } from "../../translations";
import type { Language } from "../../types";
import { fmt, formatBytes, formatDuration } from "./chatUtils";
import { useModalKeys } from "./dialogHooks";

interface VideoMessageProps {
  src: string;
  downloadUrl: string;
  name: string;
  size: number;
  caption: string;
  isMine: boolean;
  lang: Language;
  t: ChatTranslations;
  onMediaLoad?: () => void;
}

interface VideoInfo {
  width: number;
  height: number;
  duration: number | null;
}

// Shown like in a phone chat, in the video's own shape: at most 18rem wide and 20rem high.
const MAX_WIDTH = 288;
const MAX_HEIGHT = 320;

// The first frame, the length and the size; a click opens the player over the whole page.
export default function VideoMessage({ src, downloadUrl, name, size, caption, isMine, lang, t, onMediaLoad }: VideoMessageProps) {
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  if (failed) {
    // This browser cannot play it (a format it does not have): the video is offered as a download.
    return (
      <a
        href={downloadUrl}
        download={name}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex min-w-0 items-center gap-3 rounded-xl p-2 ${isMine ? "bg-white/15 hover:bg-white/25" : "bg-[var(--color-background)] hover:bg-[var(--color-border)]"}`}
      >
        <FileVideo size={28} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-start font-semibold"><bdi>{name}</bdi></span>
          <span className={`block text-xs ${isMine ? "text-white/75" : "text-[var(--color-muted)]"}`}>
            {t.videoNoPreview} · {formatBytes(size, lang)}
          </span>
        </span>
        <Download size={18} className="shrink-0" aria-label={t.download} />
      </a>
    );
  }

  const ratio = info && info.width > 0 && info.height > 0 ? info.width / info.height : 16 / 9;
  const width = Math.round(Math.min(MAX_WIDTH, MAX_HEIGHT * ratio));
  const duration = info?.duration != null ? formatDuration(info.duration) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={fmt(t.playVideo, { name: caption || name })}
        className={`group/video relative block max-w-full overflow-hidden rounded-xl bg-black outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          isMine ? "focus-visible:ring-white focus-visible:ring-offset-[var(--color-accent)]" : "focus-visible:ring-[var(--color-accent)]"
        }`}
        style={{ width, aspectRatio: ratio }}
      >
        <video
          src={`${src}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          disablePictureInPicture
          tabIndex={-1}
          aria-hidden="true"
          onLoadedMetadata={(event) => {
            const video = event.currentTarget;
            setInfo({
              width: video.videoWidth,
              height: video.videoHeight,
              duration: Number.isFinite(video.duration) ? video.duration : null,
            });
            onMediaLoad?.();
          }}
          onError={() => setFailed(true)}
          className="pointer-events-none h-full w-full object-cover"
        />
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white shadow-lg ring-1 ring-white/30 backdrop-blur-sm transition group-hover/video:scale-105 group-hover/video:bg-black/70">
            <Play size={26} className="translate-x-[2px] fill-current" />
          </span>
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-linear-to-t from-black/75 to-transparent px-2.5 pb-1.5 pt-7 text-[11px] font-semibold text-white"
        >
          <span className="flex items-center gap-1">
            <Video size={14} />
            {duration && <span dir="ltr" className="tabular-nums">{duration}</span>}
          </span>
          <span>{formatBytes(size, lang)}</span>
        </span>
      </button>

      {open && (
        <VideoViewer
          src={src}
          downloadUrl={downloadUrl}
          name={name}
          size={size}
          caption={caption}
          lang={lang}
          t={t}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

interface VideoViewerProps {
  src: string;
  downloadUrl: string;
  name: string;
  size: number;
  caption: string;
  lang: Language;
  t: ChatTranslations;
  onClose: () => void;
}

// The player over the whole page: Escape, the close button or a click beside the video closes it.
function VideoViewer({ src, downloadUrl, name, size, caption, lang, t, onClose }: VideoViewerProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useModalKeys(dialogRef, onClose);

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const closeOnBackdrop = (event: MouseEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) onClose();
  };
  const roundButton =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onClick={closeOnBackdrop}
      className="fixed inset-0 z-[90] flex flex-col bg-black/90 text-white"
    >
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3">
        <div className="min-w-0 flex-1 text-start">
          <p className="truncate text-sm font-semibold"><bdi>{name}</bdi></p>
          <p className="text-xs text-white/70">{formatBytes(size, lang)}</p>
        </div>
        <a href={downloadUrl} download={name} target="_blank" rel="noopener noreferrer" aria-label={t.download} title={t.download} className={roundButton}>
          <Download size={20} />
        </a>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.closeVideo} title={t.closeVideo} className={roundButton}>
          <X size={22} />
        </button>
      </div>

      <div onClick={closeOnBackdrop} className="flex min-h-0 flex-1 items-center justify-center px-2 pb-2 sm:px-8 sm:pb-6">
        <video src={src} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg bg-black shadow-2xl" />
      </div>

      {caption && (
        <p
          dir="auto"
          className="max-h-32 shrink-0 overflow-y-auto whitespace-pre-wrap break-words px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm leading-6 text-white/90 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"
        >
          {caption}
        </p>
      )}
    </div>,
    document.body,
  );
}
