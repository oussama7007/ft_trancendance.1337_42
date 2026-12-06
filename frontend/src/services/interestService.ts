import { API_URL } from "../config";
import { ChatApiError } from "./chatService";
import type { Language } from "../types";
import { translations } from "../translations";

export type InterestStatus = "PENDING" | "ACCEPTED" | "REJECTED";
/** linked: accepted at once because the two people already have a chat. */
export type InterestEvent = "created" | "accepted" | "declined" | "linked";
/** LISTING: the tenant wants to rent the listing. ROOMMATE: they want to share it, from a roommate post. */
export type InterestKind = "LISTING" | "ROOMMATE";

export const OPEN_NOTIFICATIONS = "#notifications";

export interface InterestRequest {
  id: number;
  /** Null once the house is deleted (then listingRemoved is true). */
  listingId: number | null;
  kind: InterestKind;
  status: InterestStatus;
  conversationId: number | null;
  createdAt: string;
  updatedAt: string;
  personId: number;
  personName: string | null;
  personAvatarUrl: string | null;
  listingTitle: Record<Language, string | null>;
  /** The house was deleted; listingTitle is then the title it had, when known. */
  listingRemoved?: boolean;
}

export interface InterestSocketEvent {
  event: InterestEvent;
  request: InterestRequest;
}

async function request<T>(url: string, method: "GET" | "PATCH" = "GET"): Promise<T> {
  const response = await fetch(`${API_URL}${url}`, { method, credentials: "include" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ChatApiError(data.message || `Request failed with status ${response.status}`, response.status, data.code);
  }
  return response.json() as Promise<T>;
}

export interface InterestStatusResponse {
  /** null only with blocked: no request yet. */
  status: InterestStatus | null;
  conversationId: number | null;
  /** One of the two blocked the other in the chat: the Contact button is turned off. */
  blocked?: boolean;
}

async function send<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${url}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ChatApiError(data.message || `Request failed with status ${response.status}`, response.status, data.code);
  }
  return response.json() as Promise<T>;
}

export const interestService = {
  /** null when this user never asked about this listing for this kind. */
  async getStatus(listingId: number, kind: InterestKind): Promise<InterestStatusResponse | null> {
    const response = await fetch(`${API_URL}/chat/interest-requests/status/${listingId}?kind=${kind}`, {
      credentials: "include",
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new ChatApiError(data.message || `Request failed with status ${response.status}`, response.status, data.code);
    }
    // The API answers an empty body (not "null") when there is no request yet.
    const text = await response.text();
    return text ? (JSON.parse(text) as InterestStatusResponse | null) : null;
  },

  /** When the two people already talk, the request is accepted at once and linked to their chat. */
  send(listingId: number, kind: InterestKind) {
    return send<InterestRequest>("/chat/interest-requests", { listingId, kind });
  },

  getIncoming() {
    return request<InterestRequest[]>("/chat/interest-requests/owner");
  },

  getSent() {
    return request<InterestRequest[]>("/chat/interest-requests/sent");
  },

  accept(requestId: number) {
    return request<{ request: InterestRequest; conversationId: number }>(`/chat/interest-requests/${requestId}/accept`, "PATCH");
  },

  decline(requestId: number) {
    return request<{ request: InterestRequest }>(`/chat/interest-requests/${requestId}/decline`, "PATCH");
  },
};

/** Chat link opened by a Contact button: with the house, so the send bar shows it ready to ask about. */
export function chatPathFor(conversationId?: number, listingId?: number): string {
  if (!conversationId) return "/chat";
  return `/chat?conversationId=${conversationId}${listingId ? `&about=${listingId}` : ""}`;
}

export function listingTitleOf(request: InterestRequest, lang: Language, fallback: string): string {
  const title = request.listingTitle[lang] || request.listingTitle.en;
  if (!request.listingRemoved) return title || `${fallback} #${request.listingId}`;
  // The house was deleted: the title it had, marked as removed (the title keeps its own direction).
  const words = translations[lang].chat.interests;
  return title ? words.removedListing.replace("{name}", `\u2068${title}\u2069`) : words.removedListingUnknown;
}

export function upsertRequest(list: InterestRequest[], incoming: InterestRequest): InterestRequest[] {
  return [incoming, ...list.filter((item) => item.id !== incoming.id)].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}
