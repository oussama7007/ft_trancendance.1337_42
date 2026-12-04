import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, KeyboardEvent, Ref } from "react";
import { Loader2, Mic, Paperclip, Send, Smile, Trash2, X } from "lucide-react";
import { translations } from "../../translations";
import type { Language } from "../../types";
import { ACCEPT_ATTRIBUTE, CHAT_LIMITS } from "../../services/chatService";
import type { ApiListingRef } from "../../services/chatService";
import ListingRefCard from "./ListingRefCard";
import { fmt, formatBytes, formatDuration } from "./chatUtils";
import EmojiPicker from "./EmojiPicker";
import type { ChatErrorMessage } from "./chatErrorFormatter";
import AttachmentTray from "./AttachmentTray";
import { MAX_FILES_PER_SEND, checkFiles, groupRejected, listNames, noticesFor } from "./attachments";
import type { CheckedFile, Notice, SendAttachment } from "./attachments";

/** Lets the chat give files dropped on the conversation to the message box. */
export interface MessageInputHandle {
  addFiles: (files: File[]) => void;
}

interface MessageInputProps {
  lang: Language;
  onSendText: (text: string) => Promise<boolean>;
  onSendAttachment: SendAttachment;
  /** Checks the storage for files sent together (and lets the user free space if needed). */
  onEnsureSpace: (needed: number, count: number) => Promise<boolean>;
  onTyping: (isTyping: boolean) => void;
  onError: (message: ChatErrorMessage) => void;
  /** The house the user came to ask about; it goes with the next text message. */
  listing?: ApiListingRef | null;
  onRemoveListing?: () => void;
  ref?: Ref<MessageInputHandle>;
}

interface Tray {
  key: number;
  files: CheckedFile[];
  notices: Notice[];
}

const MAX_TEXTAREA_HEIGHT = 128;
const TYPING_SEND_EVERY_MS = 2500;
const TYPING_STOP_AFTER_MS = 3500;
const LIVE_BARS = 36;

function pickRecordingType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

function extensionFor(mime: string): string {
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4")) return "m4a";
  return "webm";
}

function MessageInput({ lang, onSendText, onSendAttachment, onEnsureSpace, onTyping, onError, listing, onRemoveListing, ref }: MessageInputProps) {
  const t = translations[lang].chat;
  const [text, setText] = useState("");
  // The picked files, shown in the file tray until they are sent.
  const [tray, setTray] = useState<Tray | null>(null);
  const [sending, setSending] = useState(false);
  // Upload progress in percent while a file or voice message is being sent, null otherwise.
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  // Microphone loudness while recording (newest last), drawn as moving bars.
  const [levels, setLevels] = useState<number[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const sendOnStopRef = useRef(false);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const lastTypingSentRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);

  const resizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT), 44)}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
  };

  useEffect(() => { resizeTextarea(); }, [text]);

  const stopTyping = useCallback(() => {
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = null;
    if (lastTypingSentRef.current) onTyping(false);
    lastTypingSentRef.current = 0;
  }, [onTyping]);

  function signalTyping() {
    const now = Date.now();
    if (now - lastTypingSentRef.current > TYPING_SEND_EVERY_MS) {
      lastTypingSentRef.current = now;
      onTyping(true);
    }
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = window.setTimeout(stopTyping, TYPING_STOP_AFTER_MS);
  }

  const releaseMicrophone = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      sendOnStopRef.current = false;
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      releaseMicrophone();
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    };
  }, [releaseMicrophone]);

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    const max = CHAT_LIMITS.maxMessageLength;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    if (next.length > max) return;

    setText(next);
    signalTyping();
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  // Picked, pasted or dropped files (up to 10, any type): the good ones open the file tray.
  async function addFiles(files: File[]) {
    if (files.length === 0 || tray || recording || sending) return;
    const { accepted, rejected, overLimit } = await checkFiles(files, MAX_FILES_PER_SEND);
    if (accepted.length === 0) {
      // Nothing can be sent: the reason is shown in the chat, as for a single file.
      if (rejected.length === 1) onError(rejected[0].problem);
      else if (rejected.length > 1) {
        const groups = groupRejected(rejected);
        onError((l) => groups.map((group) => `${listNames(group.names, l)} — ${group.problem(l)}`).join(" · "));
      }
      return;
    }
    stopTyping();
    setEmojiOpen(false);
    setTray({ key: Date.now(), files: accepted, notices: noticesFor(rejected, overLimit) });
  }

  useImperativeHandle(ref, () => ({ addFiles: (files: File[]) => void addFiles(files) }));

  function closeTray() {
    setTray(null);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void addFiles(files);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files ?? []);
    if (files.length > 0) {
      event.preventDefault();
      void addFiles(files);
    }
  }

  async function startRecording() {
    const mimeType = pickRecordingType();
    if (!navigator.mediaDevices?.getUserMedia || !mimeType) {
      onError((l) => translations[l].chat.micUnsupported);
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError((l) => translations[l].chat.micDenied);
      return;
    }

    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
    streamRef.current = stream;
    recorderRef.current = recorder;
    chunksRef.current = [];
    sendOnStopRef.current = false;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };

    recorder.onstop = () => {
      const duration = Math.min((Date.now() - startedAtRef.current) / 1000, CHAT_LIMITS.maxAudioSeconds);
      releaseMicrophone();
      setRecording(false);
      setElapsed(0);

      if (!sendOnStopRef.current) return;
      sendOnStopRef.current = false;

      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType });
      chunksRef.current = [];
      if (blob.size === 0 || duration < 0.5) return;

      if (blob.size > CHAT_LIMITS.maxAudioSize) {
        onError((l) => fmt(translations[l].chat.errors.fileTooLarge, { max: formatBytes(CHAT_LIMITS.maxAudioSize, l) }));
        return;
      }

      const fileName = `voice-${new Date().toISOString().replace(/[:.]/g, "-")}.${extensionFor(blob.type)}`;
      setSending(true);
      setUploadProgress(0);
      void onSendAttachment(blob, fileName, "", duration, setUploadProgress).finally(() => {
        setSending(false);
        setUploadProgress(null);
      });
    };

    startedAtRef.current = Date.now();
    recorder.start(1000);
    setRecording(true);
    setElapsed(0);
    setLevels([]);

    timerRef.current = window.setInterval(() => {
      const seconds = (Date.now() - startedAtRef.current) / 1000;
      setElapsed(seconds);
      if (seconds >= CHAT_LIMITS.maxAudioSeconds && recorder.state === "recording") {
        sendOnStopRef.current = true;
        recorder.stop();
      }
    }, 250);
  }

  // Keyboard while recording, like for text: Enter sends the voice message, Escape cancels it.
  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.isComposing || event.repeat) return;
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      sendOnStopRef.current = event.key === "Enter";
      const recorder = recorderRef.current;
      if (recorder && recorder.state === "recording") recorder.stop();
      else releaseMicrophone();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recording, releaseMicrophone]);

  // Back to the text box when recording ends, so the user can keep typing.
  const wasRecording = useRef(false);
  useEffect(() => {
    if (wasRecording.current && !recording) textareaRef.current?.focus();
    wasRecording.current = recording;
  }, [recording]);

  // Live microphone meter. Created after the user clicked "record", so the browser allows the AudioContext.
  useEffect(() => {
    const stream = streamRef.current;
    if (!recording || !stream || typeof AudioContext === "undefined") return;

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
      // Square root = closer to how loud it sounds, so a normal voice fills the bars.
      const level = Math.min(1, Math.sqrt(Math.sqrt(sum / samples.length)) * 1.6);
      setLevels((previous) => [...previous.slice(-(LIVE_BARS - 1)), level]);
    }, 90);

    return () => {
      window.clearInterval(timer);
      void context.close();
    };
  }, [recording]);

  function finishRecording(send: boolean) {
    const recorder = recorderRef.current;
    sendOnStopRef.current = send;
    if (recorder && recorder.state === "recording") recorder.stop();
    else releaseMicrophone();
  }

  async function handleSend() {
    if (sending) return;
    const message = text.trim();

    if (!message && !listing) return;
    setSending(true);
    stopTyping();
    const ok = await onSendText(message);
    setSending(false);
    if (ok) setText("");
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  }

  const canSend = !sending && (Boolean(text.trim()) || Boolean(listing));
  const iconButton =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted)] transition hover:bg-[var(--color-background)] hover:text-[var(--color-text)] disabled:opacity-50";

  if (recording) {
    const bars = [...Array.from({ length: LIVE_BARS - levels.length }, () => 0), ...levels];
    return (
      <div className="flex w-full min-w-0 items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] p-2 sm:gap-3 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => finishRecording(false)} aria-label={t.cancelRecording} title={`${t.cancelRecording} (Esc)`}
          aria-keyshortcuts="Escape" className={`${iconButton} hover:bg-red-50 hover:text-red-600`}>
          <Trash2 size={20} />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full bg-[var(--color-accent-soft)] px-4 py-2" role="status" aria-live="off">
          <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
          </span>
          <span dir="ltr" className="w-10 shrink-0 text-sm font-semibold tabular-nums text-[var(--color-text)]">
            {formatDuration(elapsed)}
          </span>
          <span className="sr-only">{t.recording}</span>
          <div className="flex h-8 min-w-0 flex-1 items-center gap-[2px] overflow-hidden" aria-hidden="true">
            {bars.map((level, index) => (
              <span
                key={index}
                className="min-w-[2px] flex-1 rounded-full bg-[var(--color-accent)] transition-[height] duration-100"
                style={{ height: `${Math.max(8, Math.round(level * 100))}%`, opacity: level > 0 ? 1 : 0.3 }}
              />
            ))}
          </div>
          <span dir="ltr" className="hidden shrink-0 text-xs tabular-nums text-[var(--color-muted)] sm:inline">
            {formatDuration(CHAT_LIMITS.maxAudioSeconds)}
          </span>
        </div>

        <button type="button" onClick={() => finishRecording(true)} aria-label={t.stopAndSend} title={`${t.stopAndSend} (Enter)`}
          aria-keyshortcuts="Enter" autoFocus className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-white shadow-md transition hover:bg-[var(--color-accent-dark)] active:scale-95">
          <Send size={18} className={lang === "ar" ? "-scale-x-100" : undefined} />
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full min-w-0 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      {emojiOpen && <EmojiPicker t={t} onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />}

      {tray && (
        <AttachmentTray
          key={tray.key}
          lang={lang}
          initialFiles={tray.files}
          initialNotices={tray.notices}
          onSendAttachment={onSendAttachment}
          onEnsureSpace={onEnsureSpace}
          onClose={closeTray}
        />
      )}

      {listing && (
        <div className="flex min-w-0 items-center gap-2 border-b border-[var(--color-border)] px-3 py-2 sm:px-4">
          <div className="min-w-0 flex-1">
            <ListingRefCard listing={listing} lang={lang} t={t} tone="composer" />
          </div>
          {onRemoveListing && (
            <button type="button" onClick={onRemoveListing} disabled={sending} aria-label={t.removeListing} title={t.removeListing} className={iconButton}>
              <X size={18} />
            </button>
          )}
        </div>
      )}

      {uploadProgress !== null && (
        <div className="flex min-w-0 items-center gap-3 border-b border-[var(--color-border)] px-3 py-2 sm:px-4">
          <div
            role="progressbar"
            aria-label={t.uploading}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={uploadProgress}
            className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]"
          >
            <div
              className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--color-muted)]">
            {fmt(t.uploadProgress, { percent: uploadProgress })}
          </span>
        </div>
      )}

      <form
        className="flex w-full min-w-0 max-w-full items-end gap-1.5 p-2 sm:gap-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSend();
        }}
      >
        <input ref={fileInputRef} type="file" multiple accept={ACCEPT_ATTRIBUTE} onChange={handleFileChange} className="sr-only" tabIndex={-1} aria-hidden="true" />

        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={sending} aria-label={t.attach} title={t.attach} className={iconButton}>
          <Paperclip size={20} />
        </button>

        <button
          type="button"
          data-emoji-toggle
          onClick={() => setEmojiOpen((open) => !open)}
          aria-label={emojiOpen ? t.emoji.close : t.emoji.open}
          aria-expanded={emojiOpen}
          title={t.emoji.open}
          className={`${iconButton} ${emojiOpen ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)]" : ""}`}
        >
          <Smile size={20} />
        </button>

        <label htmlFor="message-input" className="sr-only">{t.typeMessage}</label>
        <textarea
          ref={textareaRef}
          id="message-input"
          rows={1}
          dir={text ? "auto" : undefined}
          maxLength={CHAT_LIMITS.maxMessageLength}
          className="min-w-0 max-h-32 flex-1 resize-none break-words [overflow-wrap:anywhere] rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2.5 text-sm leading-5 text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)] focus:ring-2 focus:ring-[var(--color-accent)]/20"
          placeholder={listing ? t.askAboutListing : t.typeMessage}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (event.target.value.trim()) signalTyping();
            else stopTyping();
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={stopTyping}
        />

        {canSend || sending ? (
          <button
            type="submit"
            disabled={!canSend}
            aria-label={sending ? t.uploading : t.send}
            title={sending ? t.uploading : t.send}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent)] text-white transition hover:bg-[var(--color-accent-dark)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className={lang === "ar" ? "-scale-x-100" : undefined} />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startRecording()}
            aria-label={`${t.recordVoice} (${fmt(t.maxVoice, { max: formatDuration(CHAT_LIMITS.maxAudioSeconds) })})`}
            title={`${t.recordVoice} (${fmt(t.maxVoice, { max: formatDuration(CHAT_LIMITS.maxAudioSeconds) })})`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent)] text-white transition hover:bg-[var(--color-accent-dark)]"
          >
            <Mic size={18} />
          </button>
        )}
      </form>
    </div>
  );
}

export default MessageInput;
