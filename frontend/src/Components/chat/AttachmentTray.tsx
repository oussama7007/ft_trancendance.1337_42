import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, DragEvent, KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, CircleAlert, FileText, FileVideo, Loader2, Music, Play, Plus, Send, Square, X } from "lucide-react";
import { translations } from "../../translations";
import type { ChatTranslations } from "../../translations";
import type { Language } from "../../types";
import { ACCEPT_ATTRIBUTE, CHAT_LIMITS, chatService } from "../../services/chatService";
import type { AttachmentKind } from "../../services/chatService";
import { MAX_FILES_PER_SEND, checkFiles, listNames, noticesFor, sameFile } from "./attachments";
import type { CheckedFile, Notice, SendAttachment } from "./attachments";
import { fmt, formatBytes, formatWait } from "./chatUtils";
import { useModalKeys, useObjectUrl } from "./dialogHooks";
import { sendRoom } from "./sendLimits";

type ItemStatus = "waiting" | "sending" | "sent" | "failed";

interface TrayItem {
  id: string;
  file: File;
  kind: AttachmentKind;
  caption: string;
  status: ItemStatus;
  progress: number;
}

interface AttachmentTrayProps {
  lang: Language;
  initialFiles: CheckedFile[];
  initialNotices: Notice[];
  onSendAttachment: SendAttachment;
  /** Checks the user's storage for all the files at once (and lets them free space if needed). */
  onEnsureSpace: (needed: number, count: number) => Promise<boolean>;
  /** sentAll: every file was sent. */
  onClose: (sentAll: boolean) => void;
}

let lastItemId = 0;
function toItem({ file, kind }: CheckedFile): TrayItem {
  lastItemId += 1;
  return { id: `file-${lastItemId}`, file, kind, caption: "", status: "waiting", progress: 0 };
}

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer.types).includes("Files");
}

// Several files picked at once (up to 10, any type): each one is shown, can get its own caption
// or be removed, and they are sent one after the other, like in a phone chat app.
export default function AttachmentTray({ lang, initialFiles, initialNotices, onSendAttachment, onEnsureSpace, onClose }: AttachmentTrayProps) {
  const t = translations[lang].chat;
  const [items, setItems] = useState<TrayItem[]>(() => initialFiles.map(toItem));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notices, setNotices] = useState<Notice[]>(initialNotices);
  const [storage, setStorage] = useState<{ used: number; limit: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLTextAreaElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const sendButtonRef = useRef<HTMLButtonElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const closedRef = useRef(false);
  const sendStartedRef = useRef(0);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  // While sending, the storage dialog can open on top: it gets the keyboard then.
  useModalKeys(dialogRef, () => onClose(false), !sending);

  const refreshStorage = useCallback(() => {
    chatService
      .getStorage()
      .then((data) => {
        if (!closedRef.current) setStorage({ used: data.used, limit: data.limit });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    closedRef.current = false;
    captionRef.current?.focus();
    refreshStorage();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      // Closed while sending (the chat was blocked, the page changed): stop the upload.
      closedRef.current = true;
      abortRef.current?.abort();
      document.body.style.overflow = overflow;
    };
  }, [refreshStorage]);

  // Send turns into Stop while sending, so the focus is lost when sending stops (Stop, a failed file,
  // the storage dialog closed): give it back to Send.
  useEffect(() => {
    if (!sending && document.activeElement === document.body) sendButtonRef.current?.focus();
  }, [sending]);

  const updateItem = (id: string, patch: Partial<TrayItem>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  async function addFiles(files: File[]) {
    if (sending || files.length === 0) return;
    const fresh = files.filter((file) => !items.some((item) => sameFile(item.file, file)));
    const { accepted, rejected, overLimit } = await checkFiles(fresh, MAX_FILES_PER_SEND - items.length);
    if (closedRef.current) return;
    const added = accepted.map(toItem);
    if (added.length > 0) {
      setItems((list) => [...list, ...added].slice(0, MAX_FILES_PER_SEND));
      setSelectedId(added[0].id);
    }
    setNotices(noticesFor(rejected, overLimit));
  }

  function removeItem(id: string) {
    if (sending) return;
    const index = items.findIndex((item) => item.id === id);
    const rest = items.filter((item) => item.id !== id);
    if (rest.length === 0) {
      onClose(false);
      return;
    }
    setItems(rest);
    if (selected?.id === id) setSelectedId(rest[Math.min(index, rest.length - 1)].id);
    setNotices([]);
  }

  async function sendAll() {
    if (sending) return;
    const queue = items.filter((item) => item.status !== "sent");
    if (queue.length === 0) return;
    setNotices([]);

    // The server takes a limited number of files per 10 minutes: say it before sending anything.
    const room = sendRoom("upload", queue.length);
    if (room.left < queue.length) {
      const message =
        room.waitMs === Infinity
          ? (l: Language) => fmt(translations[l].chat.tray.tooMany, { max: room.max })
          : room.left === 0
            ? (l: Language) => fmt(translations[l].chat.tray.rateWait, { time: formatWait(room.waitMs, l) })
            : (l: Language) => fmt(translations[l].chat.tray.rateRoom, { count: room.left, time: formatWait(room.waitMs, l) });
      setNotices([{ message }]);
      return;
    }

    setSending(true);
    sendStartedRef.current = Date.now();
    const total = queue.reduce((sum, item) => sum + item.file.size, 0);
    const enoughSpace = await onEnsureSpace(total, queue.length);
    if (closedRef.current) return;
    if (!enoughSpace) {
      setSending(false);
      refreshStorage();
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    let stopped = false;
    for (const item of queue) {
      if (controller.signal.aborted) {
        stopped = true;
        break;
      }
      setSelectedId(item.id);
      updateItem(item.id, { status: "sending", progress: 0 });
      const ok = await onSendAttachment(
        item.file,
        item.file.name,
        item.caption.trim(),
        undefined,
        (progress) => updateItem(item.id, { progress }),
        {
          signal: controller.signal,
          storageChecked: true,
          onError: (message) => setNotices((list) => [...list, { names: [item.file.name], message }]),
        },
      );
      if (closedRef.current) return;
      if (!ok) {
        updateItem(item.id, { status: controller.signal.aborted ? "waiting" : "failed", progress: 0 });
        stopped = true;
        break;
      }
      updateItem(item.id, { status: "sent", progress: 100 });
    }
    abortRef.current = null;
    setSending(false);

    if (!stopped) {
      onClose(true);
      return;
    }
    // The sent files are in the chat now; the others stay here to be sent again.
    setItems((list) => list.filter((item) => item.status !== "sent"));
    refreshStorage();
  }

  function handleCaptionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendAll();
    }
  }

  function handleCaptionPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    void addFiles(files);
  }

  function handleAddInput(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void addFiles(files);
  }

  // The whole screen takes the files while the tray is open: a file dropped beside the panel is added too,
  // and is never opened by the browser in place of the page. The chat behind does not get these events.
  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = sending ? "none" : "copy";
    setDragOver(!sending);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.stopPropagation();
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    void addFiles(Array.from(event.dataTransfer.files));
  }

  const unsent = items.filter((item) => item.status !== "sent");
  const unsentSize = unsent.reduce((sum, item) => sum + item.file.size, 0);
  const free = storage ? Math.max(0, storage.limit - storage.used) : null;
  const allSize = items.reduce((sum, item) => sum + item.file.size, 0);
  const doneSize = items.reduce(
    (sum, item) => sum + (item.status === "sent" ? item.file.size : item.status === "sending" ? (item.file.size * item.progress) / 100 : 0),
    0,
  );
  const percent = allSize > 0 ? Math.min(100, Math.round((doneSize / allSize) * 100)) : 0;
  const current = Math.min(items.length, items.filter((item) => item.status === "sent").length + 1);
  const iconButton =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted)] transition hover:bg-[var(--color-background)] hover:text-[var(--color-text)] disabled:opacity-40";

  return createPortal(
    <div
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/50 sm:items-center sm:p-6"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="attachment-tray-title"
        className={`flex h-full w-full flex-col overflow-hidden bg-[var(--color-surface)] sm:h-[min(88dvh,46rem)] sm:max-w-3xl sm:rounded-2xl sm:shadow-2xl ${
          dragOver ? "ring-4 ring-inset ring-[var(--color-accent)]" : ""
        }`}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--color-border)] px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-3 sm:pt-2">
          <button type="button" onClick={() => onClose(false)} disabled={sending} aria-label={t.tray.close} title={t.tray.close} className={iconButton}>
            <X size={20} />
          </button>
          <h2 id="attachment-tray-title" className="min-w-0 flex-1 truncate text-start text-base font-bold text-[var(--color-text)]">
            {fmt(t.tray.title, { count: items.length, max: MAX_FILES_PER_SEND })}
          </h2>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[var(--color-background)] p-3 sm:p-5">
          {selected && <TrayPreview key={selected.id} item={selected} lang={lang} t={t} />}
        </div>

        {selected && (
          <div className="shrink-0 border-t border-[var(--color-border)] px-3 pt-2 sm:px-4">
            <p className="mb-1.5 flex min-w-0 items-center gap-1 text-xs text-[var(--color-muted)]">
              <span className="min-w-0 truncate"><bdi>{selected.file.name}</bdi></span>
              <span className="shrink-0">· {formatBytes(selected.file.size, lang)}</span>
            </p>
            <label htmlFor="attachment-caption" className="sr-only">
              {fmt(t.tray.captionFor, { name: selected.file.name })}
            </label>
            <textarea
              ref={captionRef}
              id="attachment-caption"
              rows={1}
              dir={selected.caption ? "auto" : undefined}
              value={selected.caption}
              maxLength={CHAT_LIMITS.maxCaptionLength}
              readOnly={sending}
              placeholder={t.captionPlaceholder}
              onChange={(event) => updateItem(selected.id, { caption: event.target.value.slice(0, CHAT_LIMITS.maxCaptionLength) })}
              onKeyDown={handleCaptionKeyDown}
              onPaste={handleCaptionPaste}
              className="max-h-24 min-h-11 w-full resize-none break-words [overflow-wrap:anywhere] rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2.5 text-sm leading-5 text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)] focus:ring-2 focus:ring-[var(--color-accent)]/20"
            />
          </div>
        )}

        {notices.length > 0 && (
          <div role="alert" className="mx-3 mt-2 flex shrink-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-sm text-red-700 sm:mx-4">
            <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <ul className="max-h-24 min-w-0 flex-1 space-y-0.5 overflow-y-auto break-words text-start">
              {notices.map((notice, index) => (
                <li key={index}>
                  {notice.names && (
                    <>
                      <span className="font-semibold">{listNames(notice.names, lang)}</span>
                      {" — "}
                    </>
                  )}
                  {notice.message(lang)}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setNotices([])}
              aria-label={t.dismiss}
              className="shrink-0 rounded-lg px-1.5 py-0.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-2 px-2 sm:px-3">
          <ul aria-label={t.tray.files} className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 py-2.5">
            {items.map((item) => (
              <TrayTile
                key={item.id}
                item={item}
                selected={item.id === selected?.id}
                sending={sending}
                t={t}
                onSelect={() => setSelectedId(item.id)}
                onRemove={() => removeItem(item.id)}
              />
            ))}
            {items.length < MAX_FILES_PER_SEND && !sending && (
              <li className="shrink-0">
                <button
                  type="button"
                  onClick={() => addInputRef.current?.click()}
                  aria-label={t.tray.addMore}
                  title={t.tray.addMore}
                  className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-[var(--color-border)] text-[var(--color-muted)] transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] sm:h-16 sm:w-16"
                >
                  <Plus size={22} />
                </button>
              </li>
            )}
          </ul>

          {sending ? (
            <button
              type="button"
              onClick={() => {
                // Stop takes the place of Send: the second click of a double click on Send must not stop it.
                if (Date.now() - sendStartedRef.current >= 800) abortRef.current?.abort();
              }}
              aria-label={t.tray.stop}
              title={t.tray.stop}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-text)] text-white shadow-md transition hover:bg-red-600"
            >
              <Square size={16} className="fill-current" />
            </button>
          ) : (
            <button
              ref={sendButtonRef}
              type="button"
              onClick={() => void sendAll()}
              disabled={unsent.length === 0}
              aria-label={fmt(t.tray.send, { count: unsent.length })}
              title={fmt(t.tray.send, { count: unsent.length })}
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-white shadow-md transition hover:bg-[var(--color-accent-dark)] active:scale-95 disabled:opacity-50"
            >
              <Send size={20} className={lang === "ar" ? "-scale-x-100" : undefined} />
              <span
                aria-hidden="true"
                className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-text)] px-1 text-[11px] font-bold leading-none text-white ring-2 ring-[var(--color-surface)]"
              >
                {unsent.length}
              </span>
            </button>
          )}
        </div>

        <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          {sending ? (
            <div className="flex min-w-0 items-center gap-3">
              <div
                role="progressbar"
                aria-label={t.uploading}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]"
              >
                <div className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-200" style={{ width: `${percent}%` }} />
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--color-muted)]">
                {fmt(t.tray.progress, { current, total: items.length, percent })}
              </span>
            </div>
          ) : (
            <p className={`text-start text-xs ${free !== null && unsentSize > free ? "font-semibold text-red-600" : "text-[var(--color-muted)]"}`}>
              {free === null
                ? fmt(t.tray.total, { size: formatBytes(unsentSize, lang) })
                : fmt(unsentSize > free ? t.tray.noSpace : t.tray.space, { size: formatBytes(unsentSize, lang), free: formatBytes(free, lang) })}
            </p>
          )}
        </div>

        <input
          ref={addInputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          onChange={handleAddInput}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>
    </div>,
    document.body,
  );
}

interface TrayPreviewProps {
  item: TrayItem;
  lang: Language;
  t: ChatTranslations;
}

// The selected file, big: the picture, a player for videos and audio, or a card for documents.
function TrayPreview({ item, lang, t }: TrayPreviewProps) {
  const url = useObjectUrl(item.kind === "file" ? null : item.file);
  const [broken, setBroken] = useState(false);
  const extension = item.file.name.includes(".") ? (item.file.name.split(".").pop() ?? "").toUpperCase() : "";

  if (item.kind !== "file" && !url) return <Loader2 size={28} className="animate-spin text-[var(--color-muted)]" aria-hidden="true" />;

  if (item.kind === "image" && url && !broken) {
    return <img src={url} alt={item.file.name} onError={() => setBroken(true)} className="max-h-full max-w-full rounded-xl object-contain shadow-sm" />;
  }
  if (item.kind === "video" && url && !broken) {
    return (
      <video
        src={url}
        controls
        playsInline
        aria-label={item.file.name}
        onError={() => setBroken(true)}
        className="max-h-full max-w-full rounded-xl bg-black shadow-sm"
      />
    );
  }
  if (item.kind === "audio" && url) {
    return (
      <div className="flex w-full max-w-sm flex-col items-center gap-4">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
          <Music size={36} aria-hidden="true" />
        </span>
        <audio src={url} controls aria-label={item.file.name} className="w-full" />
      </div>
    );
  }
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-3 text-center">
      <span className="flex h-24 w-20 items-center justify-center rounded-2xl bg-[var(--color-surface)] text-[var(--color-muted)] shadow-sm ring-1 ring-[var(--color-border)]">
        {item.kind === "video" ? <FileVideo size={40} aria-hidden="true" /> : <FileText size={40} aria-hidden="true" />}
      </span>
      <p className="w-full truncate font-semibold text-[var(--color-text)]"><bdi>{item.file.name}</bdi></p>
      <p className="text-sm text-[var(--color-muted)]">
        {extension && `${extension} · `}
        {formatBytes(item.file.size, lang)}
      </p>
      {broken && <p className="text-xs text-[var(--color-muted)]">{t.tray.noPreview}</p>}
    </div>
  );
}

interface TrayTileProps {
  item: TrayItem;
  selected: boolean;
  sending: boolean;
  t: ChatTranslations;
  onSelect: () => void;
  onRemove: () => void;
}

function TrayTile({ item, selected, sending, t, onSelect, onRemove }: TrayTileProps) {
  const url = useObjectUrl(item.kind === "image" || item.kind === "video" ? item.file : null);
  const [broken, setBroken] = useState(false);
  const extension = item.file.name.includes(".") ? (item.file.name.split(".").pop() ?? "").slice(0, 4).toUpperCase() : "";

  let thumb;
  if (item.kind === "image" && url && !broken) {
    thumb = <img src={url} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" />;
  } else if (item.kind === "video" && url && !broken) {
    thumb = (
      <>
        <video
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
          aria-hidden="true"
          onError={() => setBroken(true)}
          className="pointer-events-none h-full w-full object-cover"
        />
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
            <Play size={12} className="translate-x-px fill-current" />
          </span>
        </span>
      </>
    );
  } else if (item.kind === "audio") {
    thumb = <Music size={22} className="text-[var(--color-muted)]" aria-hidden="true" />;
  } else if (item.kind === "video") {
    thumb = <FileVideo size={22} className="text-[var(--color-muted)]" aria-hidden="true" />;
  } else {
    thumb = (
      <span aria-hidden="true" className="flex flex-col items-center gap-0.5 text-[var(--color-muted)]">
        <FileText size={20} />
        {extension && <span className="text-[9px] font-bold leading-none">{extension}</span>}
      </span>
    );
  }

  return (
    <li className="relative shrink-0">
      <button
        type="button"
        onClick={onSelect}
        aria-label={item.file.name}
        aria-pressed={selected}
        title={item.file.name}
        className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border-2 bg-[var(--color-background)] transition sm:h-16 sm:w-16 ${
          selected ? "border-[var(--color-accent)]" : "border-[var(--color-border)] hover:border-[var(--color-muted)]"
        }`}
      >
        {thumb}
        {item.status === "sending" && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[11px] font-bold tabular-nums text-white">
            <span dir="ltr">{item.progress}%</span>
            <span className="absolute inset-x-0 bottom-0 h-1 bg-white/30">
              <span className="block h-full bg-[var(--color-accent)] transition-[width] duration-200" style={{ width: `${item.progress}%` }} />
            </span>
          </span>
        )}
        {item.status === "sent" && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
            <Check size={20} aria-label={t.sent} />
          </span>
        )}
        {item.status === "failed" && (
          <span className="absolute inset-0 flex items-center justify-center bg-red-600/60 text-white">
            <CircleAlert size={20} aria-label={t.tray.notSent} />
          </span>
        )}
      </button>
      {!sending && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={fmt(t.tray.remove, { name: item.file.name })}
          title={fmt(t.tray.remove, { name: item.file.name })}
          className="absolute -end-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-text)] text-white shadow ring-2 ring-[var(--color-surface)] transition hover:bg-red-600"
        >
          <X size={12} />
        </button>
      )}
    </li>
  );
}
