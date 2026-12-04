export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const CHAT_LIMITS = {
  maxMessageLength: 4000,
  maxCaptionLength: 1000,
  maxImageSize: 5 * 1024 * 1024,
  maxFileSize: 10 * 1024 * 1024,
  maxAudioSize: 3 * 1024 * 1024,
  maxVideoSize: 25 * 1024 * 1024,
  maxAudioSeconds: 120,
};

export type AttachmentKind = "image" | "video" | "audio" | "file";

export interface ApiSendLimits {
  text: { max: number; windowMs: number; recentAges: number[] };
  upload: { max: number; windowMs: number; recentAges: number[] };
}

export const ALLOWED_ATTACHMENTS: Record<string, AttachmentKind> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/gif": "image",
  "image/webp": "image",
  "video/mp4": "video",
  "video/webm": "video",
  "video/quicktime": "video",
  "audio/webm": "audio",
  "audio/ogg": "audio",
  "audio/mp4": "audio",
  "audio/mpeg": "audio",
  "audio/wav": "audio",
  "application/pdf": "file",
  "text/plain": "file",
  "application/zip": "file",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "file",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "file",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "file",
};

export const ACCEPT_ATTRIBUTE = [
  ...Object.keys(ALLOWED_ATTACHMENTS),
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".pdf", ".txt", ".zip", ".docx", ".xlsx", ".pptx", ".mp3", ".m4a", ".ogg", ".wav", ".webm", ".mp4", ".mov",
].join(",");

export function normalizeMime(type: string): string {
  const base = type.split(";")[0].trim().toLowerCase();
  const aliases: Record<string, string> = {
    "image/jpg": "image/jpeg",
    "audio/x-m4a": "audio/mp4",
    "audio/m4a": "audio/mp4",
    "audio/mp3": "audio/mpeg",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
    "application/x-zip-compressed": "application/zip",
  };
  return aliases[base] ?? base;
}

export function maxSizeFor(kind: AttachmentKind): number {
  if (kind === "image") return CHAT_LIMITS.maxImageSize;
  if (kind === "video") return CHAT_LIMITS.maxVideoSize;
  if (kind === "audio") return CHAT_LIMITS.maxAudioSize;
  return CHAT_LIMITS.maxFileSize;
}

export type MessageType = "text" | AttachmentKind;

export interface ApiAttachment {
  name: string;
  mime: string;
  size: number;
  duration: number | null;
  url: string;
  // The file is no longer on the server: shown as unavailable, never asked for.
  missing?: boolean;
}

/** The house a message asks about (sent from a listing's Contact button). */
export interface ApiListingRef {
  id: number;
  title: Record<"en" | "fr" | "ar", string>;
  city: Record<"en" | "fr" | "ar", string>;
  price: number;
  imageUrl: string | null;
}

/** The card of a house deleted since: shown as no longer available (title and city unknown for old cards). */
export interface ApiRemovedListing {
  title: Record<"en" | "fr" | "ar", string> | null;
  city: Record<"en" | "fr" | "ar", string> | null;
}

export interface ApiMessage {
  id: number;
  conversationId: number;
  isMine: boolean;
  type: MessageType;
  content: string;
  createdAt: string;
  readAt: string | null;
  deleted: boolean;
  attachment: ApiAttachment | null;
  listing?: ApiListingRef | null;
  removedListing?: ApiRemovedListing | null;
  senderName?: string;
  // Only on live "newMessage" events: true when the receiver muted this conversation.
  muted?: boolean;
}

export interface ApiPeer {
  name: string | null;
  avatarUrl: string | null;
  online: boolean;
  lastSeen: string | null;
}

export interface ApiConversation {
  id: number;
  updatedAt: string;
  peer: ApiPeer;
  lastMessage: ApiMessage | null;
  unreadCount: number;
  blockedByMe: boolean;
  blockedByPeer: boolean;
  muted: boolean;
}

export interface StorageKindUsage {
  count: number;
  size: number;
}

export interface StorageFile {
  messageId: number;
  conversationId: number;
  type: AttachmentKind;
  /** true when the user sent this file, false when they received it. */
  isMine: boolean;
  name: string;
  size: number;
  createdAt: string;
  peerName: string | null;
}

export interface ChatStorage {
  used: number;
  limit: number;
  byKind: Record<AttachmentKind, StorageKindUsage>;
  files: StorageFile[];
}

export interface PeerProfile {
  userId: number;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  bio: string | null;
  linkedin: string | null;
  instagram: string | null;
  facebook: string | null;
  online: boolean;
  lastSeen: string | null;
  blockedByMe: boolean;
  blockedByPeer: boolean;
  rating: { count: number; average: number | null };
  conversationSince: string;
}

export interface MessagesPage {
  messages: ApiMessage[];
  hasMore: boolean;
}

export class ChatApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function parseChatApiError(text: string, status: number): ChatApiError {
  try {
    const data = JSON.parse(text) as { message?: string | string[]; code?: string };
    const message = Array.isArray(data.message) ? data.message.join(", ") : data.message;
    return new ChatApiError(message || `Request failed with status ${status}`, status, data.code);
  } catch {
    return new ChatApiError(text || `Request failed with status ${status}`, status);
  }
}

async function toChatApiError(response: Response): Promise<ChatApiError> {
  const text = await response.text().catch(() => "");
  return parseChatApiError(text, response.status);
}

// fetch() cannot report upload progress, so uploads use XMLHttpRequest.
// signal: stops the upload (the promise then fails with an AbortError).
function uploadWithProgress<T>(url: string, form: FormData, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload stopped", "AbortError"));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}${url}`);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(parseChatApiError(xhr.responseText, xhr.status));
        return;
      }
      try {
        resolve(JSON.parse(xhr.responseText) as T);
      } catch {
        reject(new ChatApiError("Invalid server response", xhr.status));
      }
    };
    // Same wording as fetch, so the error formatter shows the translated "network" message.
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.onabort = () => reject(signal?.aborted ? new DOMException("Upload stopped", "AbortError") : new TypeError("Failed to fetch"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });

    xhr.send(form);
  });
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const isForm = options?.body instanceof FormData;
  const response = await fetch(`${API_URL}${url}`, {
    ...options,
    credentials: "include",
    headers: isForm ? options?.headers : { "Content-Type": "application/json", ...options?.headers },
  });

  if (!response.ok) throw await toChatApiError(response);
  return response.json() as Promise<T>;
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/")) return `${API_URL}${url}`;
  return /^https?:\/\//i.test(url) ? url : null;
}

export function attachmentUrl(attachment: ApiAttachment): string {
  return `${API_URL}${attachment.url}`;
}

/** Same file, sent as a download (images, videos and audio otherwise open in the browser). */
export function attachmentDownloadUrl(attachment: ApiAttachment): string {
  return `${attachmentUrl(attachment)}?download=1`;
}

export const chatService = {
  getConversations(search?: string) {
    const params = new URLSearchParams();
    if (search?.trim()) params.set("search", search.trim());
    const query = params.toString();
    return request<ApiConversation[]>(`/chat/conversations${query ? `?${query}` : ""}`);
  },

  getMessages(conversationId: number, before?: number) {
    const params = new URLSearchParams();
    if (before) params.set("before", String(before));
    const query = params.toString();
    return request<MessagesPage>(`/chat/conversations/${conversationId}/messages${query ? `?${query}` : ""}`);
  },

  /**
   * listingRemoved: the house of the card was deleted meanwhile. The text went without the card;
   * a card sent alone was not sent (the answer then has no message).
   */
  sendMessage(conversationId: number, content: string, listingId?: number) {
    return request<(ApiMessage & { listingRemoved?: true }) | { listingRemoved: true; id?: undefined }>(`/chat/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify(listingId ? { content, listingId } : { content }),
    });
  },

  /** The house card to show in the send bar; null for a house of neither of the two people. */
  async getListingRef(conversationId: number, listingId: number) {
    const { listing } = await request<{ listing: ApiListingRef | null }>(`/chat/conversations/${conversationId}/listings/${listingId}`);
    return listing;
  },

  /** What the user already sent in the server's rate-limit windows. */
  getSendLimits() {
    return request<ApiSendLimits>("/chat/send-limits");
  },

  sendAttachment(
    conversationId: number,
    file: Blob,
    fileName: string,
    caption?: string,
    duration?: number,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ) {
    const form = new FormData();
    if (caption?.trim()) form.append("caption", caption.trim());
    if (duration != null) form.append("duration", String(Math.round(duration)));
    // The browser sends control characters of a name as they are (possible on Linux and macOS), which the
    // server cannot read: the upload would be refused. They are dropped here, like the server does.
    const safeName = Array.from(fileName).filter((char) => char >= " " && char !== "\u007f").join("") || "file";
    form.append("file", file, safeName);

    return uploadWithProgress<ApiMessage>(`/chat/conversations/${conversationId}/attachments`, form, onProgress, signal);
  },

  getStorage() {
    return request<ChatStorage>("/chat/storage");
  },

  setMuted(conversationId: number, muted: boolean) {
    return request<{ conversationId: number; muted: boolean }>(`/chat/conversations/${conversationId}/mute`, {
      method: muted ? "POST" : "DELETE",
    });
  },

  markAsRead(conversationId: number) {
    return request<{ updated: number }>(`/chat/conversations/${conversationId}/read`, { method: "POST" });
  },

  getUnreadCount() {
    return request<{ count: number }>("/chat/unread-count");
  },

  getPeer(conversationId: number) {
    return request<PeerProfile>(`/chat/conversations/${conversationId}/peer`);
  },

  hideMessage(messageId: number) {
    return request<{ conversationId: number; messageId: number }>(`/chat/messages/${messageId}/hide`, { method: "POST" });
  },

  setBlocked(conversationId: number, blocked: boolean) {
    return request<{ conversationId: number; blockedByMe: boolean; blockedByPeer: boolean }>(
      `/chat/conversations/${conversationId}/block`,
      { method: blocked ? "POST" : "DELETE" },
    );
  },

  deleteMessage(messageId: number) {
    return request<ApiMessage>(`/chat/messages/${messageId}`, { method: "DELETE" });
  },
};
