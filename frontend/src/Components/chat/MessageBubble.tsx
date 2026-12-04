import { Ban, Check, CheckCheck, Download, FileText, FileX, Trash2 } from "lucide-react";
import { attachmentDownloadUrl, attachmentUrl } from "../../services/chatService";
import type { ApiMessage } from "../../services/chatService";
import type { ChatTranslations } from "../../translations";
import type { Language } from "../../types";
import { formatBytes, formatTime, isBigEmoji } from "./chatUtils";
import VoiceMessagePlayer from "./VoiceMessagePlayer";
import ListingRefCard, { RemovedListingCard } from "./ListingRefCard";
import VideoMessage from "./VideoMessage";

interface MessageBubbleProps {
  message: ApiMessage;
  lang: Language;
  t: ChatTranslations;
  onDelete: (message: ApiMessage) => void;
  onMediaLoad?: () => void;
}

export default function MessageBubble({ message, lang, t, onDelete, onMediaLoad }: MessageBubbleProps) {
  const isMine = message.isMine;
  const date = new Date(message.createdAt);
  const validDate = !Number.isNaN(date.getTime());
  const attachment = message.deleted ? null : message.attachment;
  // A file gone from the server is shown as unavailable: asking for it would only give a 404.
  const media = attachment?.missing ? null : attachment;
  const caption = message.deleted ? "" : message.content;
  const bigEmoji = !attachment && !message.listing && !message.removedListing && message.type === "text" && isBigEmoji(caption);
  // Pictures and videos fill the bubble, with a thin frame; the caption and time keep their padding.
  const visualMedia = Boolean(media) && (message.type === "image" || message.type === "video");

  const bubbleColors = isMine
    ? "rounded-ee-sm bg-[var(--color-accent)] text-white"
    : "rounded-es-sm border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm";
  const mutedText = isMine ? "text-white/75" : "text-[var(--color-muted)]";

  return (
    <div className={`group flex w-full min-w-0 items-center gap-1 ${isMine ? "justify-end" : "justify-start"}`}>
      {isMine && (
        <button
          type="button"
          onClick={() => onDelete(message)}
          aria-label={t.deleteTitle}
          title={t.deleteTitle}
          className="shrink-0 rounded-lg p-1.5 text-[var(--color-muted)] opacity-0 transition hover:bg-[var(--color-border)] hover:text-red-600 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
        >
          <Trash2 size={14} />
        </button>
      )}

      <div className={`min-w-0 max-w-[85%] rounded-2xl text-sm leading-6 sm:max-w-[75%] lg:max-w-[65%] 2xl:max-w-[55%] ${visualMedia ? "p-1" : "px-3 py-2"} ${bubbleColors}`}>
        {message.deleted && (
          <p className={`flex items-center gap-1.5 italic ${mutedText}`}>
            <Ban size={14} aria-hidden="true" /> {t.deletedMessage}
          </p>
        )}

        {!message.deleted && message.listing && (
          <div className={caption ? "mb-1.5" : undefined}>
            <ListingRefCard listing={message.listing} lang={lang} t={t} tone={isMine ? "mine" : "theirs"} />
          </div>
        )}

        {!message.deleted && !message.listing && message.removedListing && (
          <div className={caption ? "mb-1.5" : undefined}>
            <RemovedListingCard removed={message.removedListing} lang={lang} t={t} tone={isMine ? "mine" : "theirs"} />
          </div>
        )}

        {attachment?.missing && (
          <div className={`flex min-w-0 items-center gap-3 rounded-xl p-2 ${isMine ? "bg-white/15" : "bg-[var(--color-background)]"}`}>
            <FileX size={28} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-start font-semibold"><bdi>{attachment.name}</bdi></span>
              <span className={`block text-xs ${mutedText}`}>{t.fileUnavailable}</span>
            </span>
          </div>
        )}

        {media && message.type === "image" && (
          <a href={attachmentUrl(media)} target="_blank" rel="noopener noreferrer" aria-label={t.openImage} className="block">
            <img
              src={attachmentUrl(media)}
              alt={caption || media.name}
              loading="lazy"
              onLoad={onMediaLoad}
              className="max-h-72 w-auto max-w-full rounded-xl object-contain"
            />
          </a>
        )}

        {media && message.type === "video" && (
          <VideoMessage
            src={attachmentUrl(media)}
            downloadUrl={attachmentDownloadUrl(media)}
            name={media.name}
            size={media.size}
            caption={caption}
            isMine={isMine}
            lang={lang}
            t={t}
            onMediaLoad={onMediaLoad}
          />
        )}

        {media && message.type === "audio" && (
          <VoiceMessagePlayer
            src={attachmentUrl(media)}
            messageId={message.id}
            durationHint={media.duration ?? null}
            isMine={isMine}
            t={t}
          />
        )}

        {media && message.type === "file" && (
          <a
            href={attachmentUrl(media)}
            target="_blank"
            rel="noopener noreferrer"
            download={media.name}
            className={`flex min-w-0 items-center gap-3 rounded-xl p-2 ${isMine ? "bg-white/15 hover:bg-white/25" : "bg-[var(--color-background)] hover:bg-[var(--color-border)]"}`}
          >
            <FileText size={28} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-start font-semibold"><bdi>{media.name}</bdi></span>
              <span className={`block text-xs ${mutedText}`}>{formatBytes(media.size, lang)}</span>
            </span>
            <Download size={18} className="shrink-0" aria-label={t.download} />
          </a>
        )}

        {caption && (
          <p dir="auto" className={`whitespace-pre-wrap break-words [overflow-wrap:anywhere] [unicode-bidi:plaintext] ${attachment ? "mt-1.5" : ""} ${visualMedia ? "px-2" : ""} ${bigEmoji ? "text-4xl leading-tight" : ""}`}>
            {caption}
          </p>
        )}

        {validDate && (
          <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] leading-none ${visualMedia ? "px-2 pb-1" : ""} ${mutedText}`}>
            <span>{formatTime(date, lang)}</span>
            {isMine && !message.deleted && (
              message.readAt
                ? <CheckCheck size={14} className="text-sky-200" aria-label={t.read} />
                : <Check size={14} aria-label={t.sent} />
            )}
          </div>
        )}
      </div>
      {!isMine && (
        <button
          type="button"
          onClick={() => onDelete(message)}
          aria-label={t.deleteTitle}
          title={t.deleteTitle}
          className="shrink-0 rounded-lg p-1.5 text-[var(--color-muted)] opacity-0 transition hover:bg-[var(--color-border)] hover:text-red-600 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}
