import { ALLOWED_ATTACHMENTS, maxSizeFor, normalizeMime } from "../../services/chatService";
import type { AttachmentKind } from "../../services/chatService";
import { translations } from "../../translations";
import type { Language } from "../../types";
import type { ChatErrorMessage } from "./chatErrorFormatter";
import { fmt, formatBytes, getLocale } from "./chatUtils";
import { contentMatchesType } from "./fileSignature";

/** At most this many files are picked and sent together, whatever their type. */
export const MAX_FILES_PER_SEND = 10;

// Some systems give no type for these files: the extension tells it.
const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  pdf: "application/pdf", txt: "text/plain", zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
};

export interface CheckedFile {
  file: File;
  kind: AttachmentKind;
}

export interface RejectedFile {
  name: string;
  problem: ChatErrorMessage;
}

/** Checks a file like the server does (type, size, and a content that matches the type). */
export async function checkFile(file: File): Promise<{ ok: true; value: CheckedFile } | { ok: false; problem: ChatErrorMessage }> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = normalizeMime(file.type || TYPE_BY_EXTENSION[extension] || "");
  const kind = ALLOWED_ATTACHMENTS[mime];

  if (!kind) return { ok: false, problem: (l) => translations[l].chat.errors.fileType };
  if (file.size === 0) return { ok: false, problem: (l) => translations[l].chat.errors.emptyFile };
  if (file.size > maxSizeFor(kind)) {
    return { ok: false, problem: (l) => fmt(translations[l].chat.errors.fileTooLarge, { max: formatBytes(maxSizeFor(kind), l) }) };
  }
  // A renamed file (a text file called "photo.png") is refused here, not by a failed upload.
  if (!(await contentMatchesType(file, mime))) return { ok: false, problem: (l) => translations[l].chat.errors.fileType };

  const typed = file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
  return { ok: true, value: { file: typed, kind } };
}

/**
 * Checks the files in order and keeps at most `room` good ones.
 * overLimit: some files were left out because there was no room for them.
 */
export async function checkFiles(files: File[], room: number) {
  const accepted: CheckedFile[] = [];
  const rejected: RejectedFile[] = [];
  let overLimit = false;

  for (const file of files) {
    if (accepted.length >= room) {
      overLimit = true;
      break;
    }
    const result = await checkFile(file);
    if (result.ok) accepted.push(result.value);
    else rejected.push({ name: file.name, problem: result.problem });
  }
  return { accepted, rejected, overLimit };
}

/** A problem to show in the file tray; names are the files it is about, when there are some. */
export interface Notice {
  names?: string[];
  message: ChatErrorMessage;
}

/** Files refused for the same reason are shown together, so a long reason is not repeated for each one. */
export function groupRejected(rejected: RejectedFile[]): { names: string[]; problem: ChatErrorMessage }[] {
  const groups = new Map<string, { names: string[]; problem: ChatErrorMessage }>();
  for (const file of rejected) {
    const key = file.problem("en");
    const group = groups.get(key);
    if (group) group.names.push(file.name);
    else groups.set(key, { names: [file.name], problem: file.problem });
  }
  return [...groups.values()];
}

/** "a.png, b.exe and c.txt" in the user's language; each name keeps its own writing direction. */
export function listNames(names: string[], lang: Language): string {
  return new Intl.ListFormat(getLocale(lang), { type: "conjunction" }).format(names.map((name) => fmt("{name}", { name })));
}

export function noticesFor(rejected: RejectedFile[], overLimit: boolean): Notice[] {
  const notices: Notice[] = groupRejected(rejected).map((group) => ({ names: group.names, message: group.problem }));
  if (overLimit) notices.push({ message: (l) => fmt(translations[l].chat.tray.tooMany, { max: MAX_FILES_PER_SEND }) });
  return notices;
}

export interface SendOptions {
  /** Stops the upload. */
  signal?: AbortSignal;
  /** The storage was already checked for all the files sent together. */
  storageChecked?: boolean;
  /** Where to show a problem, instead of the chat's error banner (hidden under the file tray). */
  onError?: (message: ChatErrorMessage) => void;
}

export type SendAttachment = (
  file: Blob,
  fileName: string,
  caption: string,
  duration?: number,
  onProgress?: (percent: number) => void,
  options?: SendOptions,
) => Promise<boolean>;

/** Same file picked twice (same name, size and date): added only once. */
export function sameFile(a: File, b: File): boolean {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
}
