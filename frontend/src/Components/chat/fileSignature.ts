// The server checks that a file really is what its type says (backend/src/chat/chat-files.ts).
// The page runs the same checks before sending: a text file renamed "photo.png" is refused here,
// instead of by a failed upload that the browser console would show as an error.

function startsWith(bytes: Uint8Array, signature: number[] | string, offset = 0): boolean {
  const expected = typeof signature === "string" ? Array.from(signature, (char) => char.charCodeAt(0)) : signature;
  if (bytes.length < offset + expected.length) return false;
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

const isMp4 = (b: Uint8Array) => startsWith(b, "ftyp", 4);
const isEbml = (b: Uint8Array) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]);
const isZip = (b: Uint8Array) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]);

// The first bytes each type must start with (16 bytes are enough for all of them).
const SIGNATURES: Record<string, (head: Uint8Array) => boolean> = {
  "image/jpeg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  "image/png": (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/gif": (b) => startsWith(b, "GIF87a") || startsWith(b, "GIF89a"),
  "image/webp": (b) => startsWith(b, "RIFF") && startsWith(b, "WEBP", 8),
  "video/mp4": isMp4,
  "video/webm": isEbml,
  // Older QuickTime files can start with another box than "ftyp".
  "video/quicktime": (b) => isMp4(b) || ["moov", "mdat", "wide", "free", "skip"].some((box) => startsWith(b, box, 4)),
  "audio/webm": isEbml,
  "audio/ogg": (b) => startsWith(b, "OggS"),
  "audio/mp4": isMp4,
  "audio/mpeg": (b) => startsWith(b, "ID3") || (b.length > 1 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  "audio/wav": (b) => startsWith(b, "RIFF") && startsWith(b, "WAVE", 8),
  "application/pdf": (b) => startsWith(b, "%PDF-"),
  "application/zip": isZip,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": isZip,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": isZip,
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": isZip,
};

// A text file must be UTF-8 from start to end, without NUL bytes.
function isText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** true when the file's content matches its type, checked like the server does. */
export async function contentMatchesType(file: Blob, mime: string): Promise<boolean> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await (mime === "text/plain" ? file : file.slice(0, 16)).arrayBuffer());
  } catch {
    // The file could not be read (moved or deleted meanwhile): the upload itself will report it.
    return true;
  }
  if (mime === "text/plain") return isText(bytes);
  const check = SIGNATURES[mime];
  return check ? check(bytes) : true;
}
