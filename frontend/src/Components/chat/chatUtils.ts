import type { Language } from "../../types";
import type { ChatTranslations } from "../../translations";
import type { ApiMessage } from "../../services/chatService";

export function getLocale(lang: Language): string {
  switch (lang) {
    case "fr":
      return "fr-FR";
    case "ar":
      return "ar-MA";
    default:
      return "en-US";
  }
}

// The biggest id the server can hold (a Postgres integer).
const MAX_ID = 2_147_483_647;

/** An id from the address bar, or null when it is not one: a wrong link then asks the server nothing. */
export function idFromParam(value: string | null): number | null {
  if (!value || !/^\d{1,10}$/.test(value)) return null;
  const id = Number(value);
  return id >= 1 && id <= MAX_ID ? id : null;
}

export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? `⁨${values[key]}⁩` : match,
  );
}

export function formatBytes(bytes: number, lang: Language): string {
  const units = lang === "fr" ? ["o", "Ko", "Mo"] : lang === "ar" ? ["بايت", "ك.ب", "م.ب"] : ["B", "KB", "MB"];
  if (bytes < 1024) return `${bytes} ${units[0]}`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ${units[1]}`;
  const mb = bytes / (1024 * 1024);
  return `${new Intl.NumberFormat(getLocale(lang), { maximumFractionDigits: 1 }).format(mb)} ${units[2]}`;
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A short wait in words: "40 seconds", or the nearest whole minute ("10 minutes", not "11" for 10 min 1 s). */
export function formatWait(ms: number, lang: Language): string {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  const [value, unit] = seconds < 60 ? [seconds, "second"] : [Math.max(1, Math.round(seconds / 60)), "minute"];
  return new Intl.NumberFormat(getLocale(lang), { style: "unit", unit, unitDisplay: "long" }).format(value);
}

/** Chat times are always two-digit 24-hour HH:mm (00:11, 01:11, 13:05) in every language. */
const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

export function formatTime(date: Date, lang: Language): string {
  return new Intl.DateTimeFormat(getLocale(lang), TIME_OPTIONS).format(date);
}

export function formatLastSeen(value: string | null, lang: Language): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? formatTime(date, lang)
    : new Intl.DateTimeFormat(getLocale(lang), { day: "numeric", month: "short", ...TIME_OPTIONS }).format(date);
}

export function messagePreview(message: ApiMessage | null, t: ChatTranslations, lang: Language = "en"): string {
  if (!message) return "";
  if (message.deleted) return t.deletedMessage;
  if (message.type === "text" && (message.listing || message.removedListing)) {
    // A house deleted since keeps the title it had (unknown for old cards).
    const title = message.listing?.title ?? message.removedListing?.title;
    const house = title ? title[lang] || title.en : t.listingRemovedUnknown;
    return message.content?.trim() ? `🏠 ${message.content}` : `🏠 ${house}`;
  }

  const caption = message.content?.trim();
  switch (message.type) {
    case "image":
      return `📷 ${caption || t.photo}`;
    case "video":
      return `🎬 ${caption || t.video}`;
    case "audio":
      return `🎤 ${t.voiceMessage}${message.attachment?.duration ? ` (${formatDuration(message.attachment.duration)})` : ""}`;
    case "file":
      return `📎 ${caption || message.attachment?.name || t.fileLabel}`;
    default:
      return message.content;
  }
}

export function initialOf(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? Array.from(trimmed)[0].toUpperCase() : "?";
}

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u;

export function isBigEmoji(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 40 || !EMOJI_ONLY.test(trimmed) || /^[\d#*\s]+$/.test(trimmed)) return false;

  const compact = trimmed.replace(/\s/g, "");
  const count = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(compact)).length
    : Array.from(compact).length;
  return count <= 3;
}

