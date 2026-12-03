import { useCallback, useEffect, useRef, useState } from "react";
import { HardDrive } from "lucide-react";
import { translations } from "../../translations";
import type { Language } from "../../types";
import type { ChatStorage } from "../../services/chatService";
import { ChatStorageManager } from "../settings/ChatStorageManager";
import { fmt, formatBytes } from "./chatUtils";
import { useModalKeys } from "./dialogHooks";

interface StorageFullDialogProps {
  lang: Language;
  /** Size in bytes of the file (or of all the files) the user wants to send. */
  needed: number;
  /** How many files: several files sent together get their own wording. */
  count?: number;
  onSend: () => void;
  onCancel: () => void;
}

// Shown when a file does not fit in the user's storage: they can remove files right here,
// and send as soon as there is enough room, without losing the file they picked.
export default function StorageFullDialog({ lang, needed, count = 1, onSend, onCancel }: StorageFullDialogProps) {
  const t = translations[lang].chat.storageSettings;
  const [storage, setStorage] = useState<ChatStorage | null>(null);
  const handleStorageChange = useCallback((data: ChatStorage) => setStorage(data), []);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  // It can open over the file tray: it takes the keyboard (Escape cancels, Tab stays inside).
  useModalKeys(dialogRef, onCancel);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => cancelRef.current?.focus(), []);
  const many = count > 1;

  const free = storage ? Math.max(0, storage.limit - storage.used) : null;
  const enough = free !== null && free >= needed;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-3 sm:items-center sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="storage-full-title"
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col rounded-2xl bg-[var(--color-surface)] p-5 shadow-2xl sm:max-h-[85vh]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <HardDrive size={19} />
          </div>
          <h2 id="storage-full-title" className="text-start text-lg font-bold text-[var(--color-text)]">
            {t.fullTitle}
          </h2>
        </div>

        <p
          role="status"
          className={`mt-3 rounded-xl p-3 text-start text-sm leading-6 ${enough ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}
        >
          {enough
            ? many ? t.enoughTextMany : t.enoughText
            : fmt(many ? t.fullTextMany : t.fullText, { count, size: formatBytes(needed, lang), free: formatBytes(free ?? 0, lang) })}
        </p>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <ChatStorageManager lang={lang} onStorageChange={handleStorageChange} />
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onSend}
            disabled={!enough}
            className="h-11 w-full rounded-xl bg-[var(--color-accent)] px-4 text-sm font-bold text-white transition hover:bg-[var(--color-accent-dark)] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1"
          >
            {t.sendNow}
          </button>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="h-11 w-full rounded-xl px-4 text-sm font-bold text-[var(--color-muted)] transition hover:bg-[var(--color-background)] hover:text-[var(--color-text)] sm:flex-1"
          >
            {translations[lang].chat.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
