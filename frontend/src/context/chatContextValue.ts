import { createContext, useContext } from "react";
import type { Socket } from "socket.io-client";
import type { InterestRequest } from "../services/interestService";

export type PermissionState = NotificationPermission | "unsupported";

// "on": pop-ups are shown · "off": turned off in Settings (or not turned on yet)
// "blocked": refused in the browser settings · "unsupported": the browser has no notifications
export type DesktopNotificationState = "on" | "off" | "blocked" | "unsupported";

export interface ChatContextValue {
  socket: Socket | null;
  unreadTotal: number;
  refreshUnread: () => void;
  setActiveConversation: (conversationId: number | null) => void;
  desktopNotifications: DesktopNotificationState;
  setDesktopNotifications: (enabled: boolean) => Promise<void>;

  incomingRequests: InterestRequest[];
  sentRequests: InterestRequest[];
  notificationCount: number;
  acceptInterest: (requestId: number) => Promise<number | null>;
  declineInterest: (requestId: number) => Promise<boolean>;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  markNotificationsSeen: () => void;
  /** Requests last changed before this time (ms) are hidden from the bell menu. */
  notificationsClearedAt: number;
  /** Hides every answered or sent request; requests waiting for your answer stay. */
  clearNotifications: () => void;
}

export const ChatContext = createContext<ChatContextValue>({
  socket: null,
  unreadTotal: 0,
  refreshUnread: () => undefined,
  setActiveConversation: () => undefined,
  desktopNotifications: "unsupported",
  setDesktopNotifications: async () => undefined,
  incomingRequests: [],
  sentRequests: [],
  notificationCount: 0,
  acceptInterest: async () => null,
  declineInterest: async () => false,
  notificationsOpen: false,
  setNotificationsOpen: () => undefined,
  markNotificationsSeen: () => undefined,
  notificationsClearedAt: 0,
  clearNotifications: () => undefined,
});

export function useChat() {
  return useContext(ChatContext);
}
