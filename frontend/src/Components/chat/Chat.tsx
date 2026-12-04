import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { ArrowLeft, ArrowRight, Bell, BellOff, MessageSquareOff } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import ConversationList from "./ConversationList";
import MessageList from "./MessageList";
import MessageInput from "./MessageInput";
import type { MessageInputHandle } from "./MessageInput";
import ChatAvatar from "./ChatAvatar";
import PeerProfilePanel from "./PeerProfilePanel";
import type { Language } from "../../types";
import { ChatApiError, chatService } from "../../services/chatService";
import type { ApiConversation, ApiListingRef, ApiMessage } from "../../services/chatService";
import { translations } from "../../translations";
import { chatError, type ChatErrorMessage } from "./chatErrorFormatter";
import { finishSend, reserveSend, syncSendLimits, type SendKind } from "./sendLimits";
import { fmt, formatLastSeen, idFromParam } from "./chatUtils";
import ChatHandshake from "../handshakes/ChatHandshake";
import { useChat } from "../../context/chatContextValue";
import ConfirmDialog from "./ConfirmDialog";
import type { ConfirmAction } from "./ConfirmDialog";
import StorageFullDialog from "./StorageFullDialog";
import type { SendOptions } from "./attachments";

interface Thread {
  messages: ApiMessage[];
  hasMore: boolean;
  loadingOlder: boolean;
}

interface ChatProps {
  lang: Language;
}

const TYPING_TIMEOUT_MS = 5000;

// A read receipt can arrive before an older copy of the same message
// (the HTTP answer or the socket echo), so a message never goes back from read to unread.
function keepReadAt(incoming: ApiMessage, known: ApiMessage | null | undefined): ApiMessage {
  return known?.id === incoming.id && known.readAt && !incoming.readAt ? { ...incoming, readAt: known.readAt } : incoming;
}

function mergeMessages(current: ApiMessage[], incoming: ApiMessage[]): ApiMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, keepReadAt(message, byId.get(message.id)));
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

function Chat({ lang }: ChatProps) {
  const t = translations[lang] ?? translations.en;
  const { socket, refreshUnread, setActiveConversation } = useChat();

  const [conversations, setConversations] = useState<ApiConversation[]>([]);
  const [threads, setThreads] = useState<Record<number, Thread>>({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showList, setShowList] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [typingIds, setTypingIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ChatErrorMessage | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ title: string; description?: string; actions: ConfirmAction[] } | null>(null);
  // Open while a file waits for the user to free storage; resolve(true) sends it, resolve(false) cancels.
  const [storagePrompt, setStoragePrompt] = useState<{ needed: number; count: number; resolve: (send: boolean) => void } | null>(null);
  const messageInputRef = useRef<MessageInputHandle | null>(null);
  // Files dragged over the conversation: dragenter/dragleave fire for every child, so they are counted.
  const [draggingFiles, setDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = idFromParam(searchParams.get("conversationId"));
  // ?about=<listing id>: the user came from a house's Contact button; the send bar shows that house.
  const aboutId = idFromParam(searchParams.get("about"));
  const [aboutListing, setAboutListing] = useState<ApiListingRef | null>(null);

  const selectedIdRef = useRef<number | null>(null);
  const conversationsRef = useRef<ApiConversation[]>([]);
  const threadsRef = useRef<Record<number, Thread>>({});
  const typingTimers = useRef(new Map<number, number>());
  const peerReadAt = useRef(new Map<number, string>());

  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);
  useEffect(() => { threadsRef.current = threads; }, [threads]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    setActiveConversation(selectedId);
  }, [selectedId, setActiveConversation]);

  useEffect(() => () => setActiveConversation(null), [setActiveConversation]);

  const isOnScreen = (conversationId: number) =>
    selectedIdRef.current === conversationId && document.visibilityState === "visible";

  const markRead = useCallback((conversationId: number) => {
    setConversations((previous) =>
      previous.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)),
    );
    chatService.markAsRead(conversationId).then(refreshUnread).catch(() => undefined);
  }, [refreshUnread]);

  useEffect(() => {
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const list = await chatService.getConversations(searchQuery);
        if (cancelled) return;
        setConversations(list);
        setError(null);
        const requested = requestedId && list.some((c) => c.id === requestedId) ? requestedId : null;
        if (requested) setShowList(false);
        setSelectedId((previousId) => {
          if (requested) return requested;
          if (previousId !== null && list.some((c) => c.id === previousId)) return previousId;
          // Like WhatsApp: never open a conversation by itself, so its messages
          // stay unread (with their counter) until the user clicks it.
          return searchQuery.trim() ? previousId : null;
        });
      } catch (err) {
        if (!cancelled) setError(() => chatError(err, "loadError"));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, searchQuery ? 300 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, reloadKey, requestedId]);

  // Asked only once the conversation is known to be ours, so a wrong id in the URL sends no request.
  useEffect(() => {
    if (!aboutId || !requestedId || selectedId !== requestedId) return;
    let cancelled = false;
    chatService
      .getListingRef(requestedId, aboutId)
      .then((listing) => { if (!cancelled) setAboutListing(listing); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [requestedId, aboutId, selectedId]);

  // The server's count of what we already sent (again after a reconnect: a restarted server starts at zero).
  useEffect(() => {
    chatService.getSendLimits().then(syncSendLimits).catch(() => undefined);
  }, [reloadKey]);

  const clearAboutListing = useCallback(() => {
    setAboutListing(null);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("about");
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  // Only in the conversation it was opened for, and only while the URL still asks about it.
  const shownListing =
    aboutListing && selected?.id === requestedId && aboutListing.id === aboutId ? aboutListing : null;
  const thread = selectedId !== null ? threads[selectedId] : undefined;

  useEffect(() => {
    if (selectedId === null) return;
    let cancelled = false;

    chatService
      .getMessages(selectedId)
      .then((page) => {
        if (cancelled) return;
        setThreads((previous) => ({
          ...previous,
          [selectedId]: {
            messages: mergeMessages(previous[selectedId]?.messages ?? [], page.messages),
            hasMore: previous[selectedId]?.hasMore ?? page.hasMore,
            loadingOlder: false,
          },
        }));
        const conversation = conversationsRef.current.find((c) => c.id === selectedId);
        if (conversation?.unreadCount && document.visibilityState === "visible") markRead(selectedId);
      })
      .catch((err) => {
        if (!cancelled) setError(() => chatError(err, "loadError"));
      });

    return () => { cancelled = true; };
  }, [selectedId, reloadKey, markRead]);

  useEffect(() => {
    const onVisible = () => {
      const id = selectedIdRef.current;
      if (document.visibilityState !== "visible" || id === null) return;
      if (conversationsRef.current.find((c) => c.id === id)?.unreadCount) markRead(id);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [markRead]);

  async function loadOlder() {
    if (selectedId === null || !thread || thread.loadingOlder || !thread.hasMore) return;
    const conversationId = selectedId;
    const before = thread.messages[0]?.id;

    setThreads((previous) => ({ ...previous, [conversationId]: { ...previous[conversationId], loadingOlder: true } }));
    try {
      const page = await chatService.getMessages(conversationId, before);
      setThreads((previous) => ({
        ...previous,
        [conversationId]: {
          messages: mergeMessages(previous[conversationId]?.messages ?? [], page.messages),
          hasMore: page.hasMore,
          loadingOlder: false,
        },
      }));
    } catch (err) {
      setThreads((previous) => ({ ...previous, [conversationId]: { ...previous[conversationId], loadingOlder: false } }));
      setError(() => chatError(err, "loadError"));
    }
  }

  const addMessage = useCallback((incoming: ApiMessage) => {
    const readAt = peerReadAt.current.get(incoming.conversationId);
    const message =
      incoming.isMine && !incoming.readAt && readAt && new Date(incoming.createdAt) <= new Date(readAt)
        ? { ...incoming, readAt }
        : incoming;
    const id = message.conversationId;

    setThreads((previous) =>
      previous[id]
        ? { ...previous, [id]: { ...previous[id], messages: mergeMessages(previous[id].messages, [message]) } }
        : previous,
    );

    setConversations((previous) => {
      const existing = previous.find((c) => c.id === id);
      if (!existing) return previous;
      const isNewer = !existing.lastMessage || message.id >= existing.lastMessage.id;
      const countsAsUnread = !message.isMine && !isOnScreen(id) && isNewer && !message.deleted;
      const updated: ApiConversation = {
        ...existing,
        lastMessage: isNewer ? keepReadAt(message, existing.lastMessage) : existing.lastMessage,
        updatedAt: isNewer ? message.createdAt : existing.updatedAt,
        unreadCount: countsAsUnread ? existing.unreadCount + 1 : existing.unreadCount,
      };
      return [updated, ...previous.filter((c) => c.id !== id)];
    });
  }, []);

  const removeMessage = useCallback((conversationId: number, messageId: number) => {
    const current = threadsRef.current[conversationId];
    setThreads((previous) => {
      const thread = previous[conversationId];
      if (!thread) return previous;
      return { ...previous, [conversationId]: { ...thread, messages: thread.messages.filter((m) => m.id !== messageId) } };
    });

    const target = conversationsRef.current.find((c) => c.id === conversationId);
    if (target?.lastMessage?.id !== messageId) return;
    if (!current) {
      setReloadKey((key) => key + 1);
      return;
    }
    const newLast = current.messages.filter((m) => m.id !== messageId).at(-1) ?? null;
    setConversations((previous) => previous.map((c) => (c.id === conversationId ? { ...c, lastMessage: newLast } : c)));
  }, []);

  const updateTypingIds = useCallback((conversationId: number, isTyping: boolean) => {
    setTypingIds((previous) => {
      if (previous.has(conversationId) === isTyping) return previous;
      const next = new Set(previous);
      if (isTyping) next.add(conversationId);
      else next.delete(conversationId);
      return next;
    });
  }, []);

  const setTyping = useCallback((conversationId: number, isTyping: boolean) => {
    const timers = typingTimers.current;
    window.clearTimeout(timers.get(conversationId));
    timers.delete(conversationId);
    updateTypingIds(conversationId, isTyping);

    if (isTyping) {
      timers.set(conversationId, window.setTimeout(() => {
        timers.delete(conversationId);
        updateTypingIds(conversationId, false);
      }, TYPING_TIMEOUT_MS));
    }
  }, [updateTypingIds]);

  useEffect(() => {
    const timers = typingTimers.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (message: ApiMessage) => {
      if (!conversationsRef.current.some((c) => c.id === message.conversationId)) {
        setReloadKey((key) => key + 1);
        return;
      }
      addMessage(message);
      if (!message.isMine) {
        setTyping(message.conversationId, false);
        if (isOnScreen(message.conversationId)) markRead(message.conversationId);
      }
    };

    // Only replace a message that is already shown: one hidden with "delete for me" must not come back.
    const handleDeleted = (message: ApiMessage) => {
      setThreads((previous) => {
        const thread = previous[message.conversationId];
        if (!thread || !thread.messages.some((m) => m.id === message.id)) return previous;
        return {
          ...previous,
          [message.conversationId]: {
            ...thread,
            messages: thread.messages.map((m) => (m.id === message.id ? message : m)),
          },
        };
      });
      setConversations((previous) =>
        previous.map((c) =>
          c.id === message.conversationId && c.lastMessage?.id === message.id ? { ...c, lastMessage: message } : c,
        ),
      );
    };

    const handlePeerUpdated = ({ conversationId, name, avatarUrl }: { conversationId: number; name: string | null; avatarUrl: string | null }) => {
      setConversations((previous) =>
        previous.map((c) => (c.id === Number(conversationId) ? { ...c, peer: { ...c.peer, name, avatarUrl } } : c)),
      );
    };

    const handleHidden = ({ conversationId, messageId }: { conversationId: number; messageId: number }) =>
      removeMessage(Number(conversationId), Number(messageId));

    const handleBlockChanged = ({ conversationId, blockedByMe, blockedByPeer }: { conversationId: number; blockedByMe: boolean; blockedByPeer: boolean }) => {
      setConversations((previous) =>
        previous.map((c) => (c.id === Number(conversationId) ? { ...c, blockedByMe, blockedByPeer } : c)),
      );
      if (blockedByMe || blockedByPeer) setTyping(Number(conversationId), false);
    };

    const handleRead = ({ conversationId, readAt }: { conversationId: number; readAt: string }) => {
      peerReadAt.current.set(conversationId, readAt);
      setThreads((previous) => {
        const current = previous[conversationId];
        if (!current) return previous;
        return {
          ...previous,
          [conversationId]: {
            ...current,
            messages: current.messages.map((m) => (m.isMine && !m.readAt ? { ...m, readAt } : m)),
          },
        };
      });
      setConversations((previous) =>
        previous.map((c) =>
          c.id === conversationId && c.lastMessage?.isMine && !c.lastMessage.readAt
            ? { ...c, lastMessage: { ...c.lastMessage, readAt } }
            : c,
        ),
      );
    };

    const handleConversationRead = ({ conversationId }: { conversationId: number }) => {
      setConversations((previous) => previous.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    };

    const handlePresence = ({ conversationId, online, lastSeen }: { conversationId: number; online: boolean; lastSeen: string | null }) => {
      setConversations((previous) =>
        previous.map((c) =>
          c.id === conversationId ? { ...c, peer: { ...c.peer, online, lastSeen: lastSeen ?? c.peer.lastSeen } } : c,
        ),
      );
      if (!online) setTyping(conversationId, false);
    };

    const handleTyping = ({ conversationId, isTyping }: { conversationId: number; isTyping: boolean }) =>
      setTyping(Number(conversationId), Boolean(isTyping));

    const handleReconnect = () => setReloadKey((key) => key + 1);

    const handleMuteChanged = ({ conversationId, muted }: { conversationId: number; muted: boolean }) =>
      setConversations((previous) => previous.map((c) => (c.id === Number(conversationId) ? { ...c, muted } : c)));

    socket.on("newMessage", handleNewMessage);
    socket.on("messageDeleted", handleDeleted);
    socket.on("messageHidden", handleHidden);
    socket.on("peerUpdated", handlePeerUpdated);
    socket.on("blockChanged", handleBlockChanged);
    socket.on("messagesRead", handleRead);
    socket.on("conversationRead", handleConversationRead);
    socket.on("presence", handlePresence);
    socket.on("typing", handleTyping);
    socket.on("muteChanged", handleMuteChanged);
    socket.io.on("reconnect", handleReconnect);

    return () => {
      socket.off("newMessage", handleNewMessage);
      socket.off("messageDeleted", handleDeleted);
      socket.off("messageHidden", handleHidden);
      socket.off("peerUpdated", handlePeerUpdated);
      socket.off("blockChanged", handleBlockChanged);
      socket.off("messagesRead", handleRead);
      socket.off("conversationRead", handleConversationRead);
      socket.off("presence", handlePresence);
      socket.off("typing", handleTyping);
      socket.off("muteChanged", handleMuteChanged);
      socket.io.off("reconnect", handleReconnect);
    };
  }, [socket, addMessage, markRead, setTyping, removeMessage]);

  // The server counts a send only once its checks passed (a file over the storage quota is counted too).
  function countedByServer(err: unknown, kind: SendKind): boolean {
    if (!(err instanceof ChatApiError) || err.status < 400 || err.status >= 500) return true;
    return kind === "upload" && (err.code === "QUOTA" || err.code === "SERVER_STORAGE_FULL");
  }

  function afterSendError(err: unknown, kind: SendKind, sendId: string) {
    finishSend(kind, sendId, countedByServer(err, kind));
    // Refused anyway (another device): take the server's count again.
    if (err instanceof ChatApiError && err.status === 429) {
      chatService.getSendLimits().then(syncSendLimits).catch(() => undefined);
    }
  }

  // Same message as a refused send, without sending the request.
  function showTooFast(report?: (message: ChatErrorMessage) => void) {
    const message = chatError(new ChatApiError("Too fast", 429, "RATE_LIMIT"), "sendError");
    if (report) report(message);
    else setError(() => message);
  }

  async function handleSendText(content: string): Promise<boolean> {
    if (!selected) return false;
    setError(null);
    const slot = reserveSend("text");
    if (!slot.ok) {
      showTooFast();
      return false;
    }
    try {
      const listingId = shownListing?.id;
      const result = await chatService.sendMessage(selected.id, content, listingId);
      const saved = result.id !== undefined;
      if (result.id !== undefined) addMessage(result);
      finishSend("text", slot.id, saved);
      if (listingId) clearAboutListing();
      // The house was deleted while its card waited in the send bar: the card is gone, and the chat says why.
      if (result.listingRemoved) {
        setError(() => (l: Language) => (saved ? translations[l].chat.listingGoneSentWithout : translations[l].chat.listingGone));
      }
      return true;
    } catch (err) {
      afterSendError(err, "text", slot.id);
      setError(() => chatError(err, "sendError"));
      return false;
    }
  }

  async function handleSendAttachment(
    file: Blob,
    fileName: string,
    caption: string,
    duration?: number,
    onProgress?: (percent: number) => void,
    options: SendOptions = {},
  ): Promise<boolean> {
    if (!selected) return false;
    const conversationId = selected.id;
    const report = options.onError;
    if (!report) setError(null);

    const firstSlot = reserveSend("upload");
    if (!firstSlot.ok) {
      showTooFast(report);
      return false;
    }
    let sendId = firstSlot.id;

    // Check the storage before every upload, so a big video is not uploaded for nothing
    // (files sent together were checked all at once). If the check fails, the server still checks below.
    const storage = options.storageChecked ? null : await chatService.getStorage().catch(() => null);
    if (storage && storage.used + file.size > storage.limit && !(await waitForFreeSpace(file.size))) {
      finishSend("upload", sendId, false);
      return false;
    }

    for (;;) {
      try {
        addMessage(await chatService.sendAttachment(conversationId, file, fileName, caption, duration, onProgress, options.signal));
        finishSend("upload", sendId, true);
        return true;
      } catch (err) {
        afterSendError(err, "upload", sendId);
        // Stopped by the user: nothing to report.
        if (err instanceof DOMException && err.name === "AbortError") return false;
        // Storage filled up meanwhile (another tab, a race): ask again instead of just failing.
        if (err instanceof ChatApiError && err.code === "QUOTA") {
          if (!(await waitForFreeSpace(file.size))) return false;
          const nextSlot = reserveSend("upload");
          if (!nextSlot.ok) {
            showTooFast(report);
            return false;
          }
          sendId = nextSlot.id;
          continue;
        }
        const message = chatError(err, "sendError");
        if (report) report(message);
        else setError(() => message);
        return false;
      }
    }
  }

  function waitForFreeSpace(needed: number, count = 1): Promise<boolean> {
    return new Promise((resolve) => setStoragePrompt({ needed, count, resolve }));
  }

  // Files sent together: one storage check for all of them, before the first upload.
  async function ensureSpace(needed: number, count: number): Promise<boolean> {
    const storage = await chatService.getStorage().catch(() => null);
    if (!storage || storage.used + needed <= storage.limit) return true;
    return waitForFreeSpace(needed, count);
  }

  const canDropFiles = Boolean(selected && !selected.blockedByMe && !selected.blockedByPeer);
  const draggedFiles = (event: DragEvent) => canDropFiles && Array.from(event.dataTransfer.types).includes("Files");

  function handleDragEnter(event: DragEvent) {
    if (!draggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFiles(true);
  }

  function handleDragOver(event: DragEvent) {
    if (!draggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: DragEvent) {
    if (!draggedFiles(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFiles(false);
  }

  function handleDrop(event: DragEvent) {
    if (!draggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFiles(false);
    messageInputRef.current?.addFiles(Array.from(event.dataTransfer.files));
  }

  function closeStoragePrompt(send: boolean) {
    storagePrompt?.resolve(send);
    setStoragePrompt(null);
  }

  async function runAction(action: () => Promise<void>) {
    setDialog(null);
    try {
      await action();
    } catch (err) {
      setError(() => chatError(err, "sendError"));
    }
  }

  function handleDelete(message: ApiMessage) {
    // "Delete for me" comes first: it frees the user's storage while the other person keeps the message.
    const actions: ConfirmAction[] = [{
      label: t.chat.deleteForMe,
      tone: "primary",
      onSelect: () => void runAction(async () => {
        await chatService.hideMessage(message.id);
        removeMessage(message.conversationId, message.id);
      }),
    }];
    if (message.isMine && !message.deleted) {
      actions.push({
        label: t.chat.deleteForEveryone,
        tone: "danger",
        onSelect: () => void runAction(async () => addMessage(await chatService.deleteMessage(message.id))),
      });
    }
    setDialog({ title: t.chat.deleteTitle, description: t.chat.deleteForMeHint, actions });
  }

  function applyBlockState(conversationId: number, blockedByMe: boolean, blockedByPeer: boolean) {
    setConversations((previous) =>
      previous.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              blockedByMe,
              blockedByPeer,
              peer: blockedByMe || blockedByPeer ? { ...c.peer, online: false, lastSeen: null } : c.peer,
            }
          : c,
      ),
    );
  }

  function requestBlock(blocked: boolean) {
    if (!selected) return;
    const conversationId = selected.id;
    const name = selected.peer.name ?? t.chat.conversation;
    setDialog({
      title: fmt(blocked ? t.chat.blockTitle : t.chat.unblockTitle, { name }),
      description: blocked ? fmt(t.chat.blockText, { name }) : t.chat.unblockText,
      actions: [{
        label: blocked ? t.chat.block : t.chat.unblock,
        tone: blocked ? "danger" : "primary",
        onSelect: () => void runAction(async () => {
          const state = await chatService.setBlocked(conversationId, blocked);
          applyBlockState(conversationId, state.blockedByMe, state.blockedByPeer);
        }),
      }],
    });
  }

  const handleTypingSignal = useCallback((isTyping: boolean) => {
    const id = selectedIdRef.current;
    if (id !== null) socket?.emit("typing", { conversationId: id, isTyping });
  }, [socket]);

  async function toggleMute(conversation: ApiConversation) {
    const muted = !conversation.muted;
    const setMutedLocally = (value: boolean) =>
      setConversations((previous) => previous.map((c) => (c.id === conversation.id ? { ...c, muted: value } : c)));

    setMutedLocally(muted);
    try {
      await chatService.setMuted(conversation.id, muted);
    } catch (err) {
      setMutedLocally(!muted);
      setError(() => chatError(err, "sendError"));
    }
  }

  function closeConversation() {
    setSelectedId(null);
    setShowList(true);
    setProfileOpen(false);
  }

  function handleSelectConversation(conversation: ApiConversation) {
    setSelectedId(conversation.id);
    setShowList(false);
    setProfileOpen(false);
  }

  if (isLoading && conversations.length === 0) {
    return (
      <div className="flex h-[calc(100dvh-5.5rem)] min-h-[320px] w-full items-center justify-center bg-[var(--color-surface)] text-[var(--color-muted)]">
        <p>{t.chat.loadingConversations}</p>
      </div>
    );
  }

  if (conversations.length === 0 && !searchQuery.trim()) {
    return (
      <div className="flex h-[calc(100dvh-5.5rem)] min-h-[320px] w-full flex-col items-center justify-center bg-[var(--color-surface)] p-8 text-center">
        <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] shadow-sm">
          <MessageSquareOff className="h-12 w-12 stroke-[1.5]" />
        </div>
        <h2 className="mb-2 text-2xl font-bold text-[var(--color-text)]">{t.chat.noConversationsTitle}</h2>
        <p className="max-w-md text-sm leading-relaxed text-[var(--color-muted)]">{t.chat.noConversationsDesc}</p>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error(lang)}</p>}
      </div>
    );
  }

  const peerName = selected?.peer.name ?? t.chat.conversation;
  const isPeerTyping = selected ? typingIds.has(selected.id) : false;
  const lastSeen = selected && !selected.peer.online ? formatLastSeen(selected.peer.lastSeen, lang) : null;
  const statusText = isPeerTyping
    ? t.chat.typing
    : selected?.peer.online
      ? t.chat.online
      : lastSeen
        ? fmt(t.chat.lastSeen, { time: lastSeen })
        : t.chat.offline;

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] min-h-[320px] w-full flex-col overflow-hidden bg-[var(--color-surface)]">
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className={`${showList ? "flex" : "hidden"} h-full min-h-0 w-full min-w-0 shrink-0 flex-col lg:flex lg:w-80 xl:w-96`}>
          <ConversationList
            conversations={conversations}
            selectedConversationId={selectedId}
            typingConversationIds={typingIds}
            onSelectConversation={handleSelectConversation}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            lang={lang}
          />
        </div>

        <div
          className={`${showList ? "hidden" : "flex"} relative h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-background)] lg:flex`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {draggingFiles && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
              <div className="flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-[var(--color-accent)] bg-[var(--color-surface)]/90 p-6 text-center text-base font-bold text-[var(--color-accent-dark)] shadow-lg">
                {t.chat.tray.dropHere}
              </div>
            </div>
          )}
          {selected ? (
            <>
              <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-2 shadow-sm sm:gap-3 sm:px-4 sm:py-3 lg:px-6">
                <button
                  type="button"
                  onClick={closeConversation}
                  aria-label={t.chat.back}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-background)] text-[var(--color-text)] transition hover:bg-[var(--color-border)] lg:hidden"
                >
                  {lang === "ar" ? <ArrowRight size={20} /> : <ArrowLeft size={20} />}
                </button>

                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label={t.chat.viewProfile}
                  title={t.chat.viewProfile}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1 text-start transition hover:bg-[var(--color-background)] sm:gap-3"
                >
                  <ChatAvatar
                    name={peerName}
                    avatarUrl={selected.peer.avatarUrl}
                    online={selected.peer.online}
                    size="sm"
                    onlineLabel={t.chat.online}
                    offlineLabel={t.chat.offline}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-start text-base font-bold text-[var(--color-text)] sm:text-lg"><bdi>{peerName}</bdi></span>
                    <span className={`block truncate text-xs ${isPeerTyping ? "italic text-[var(--color-accent-dark)]" : "text-[var(--color-muted)]"}`}>
                      {statusText}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleMute(selected)}
                  aria-pressed={selected.muted}
                  aria-label={fmt(selected.muted ? t.chat.unmute : t.chat.mute, { name: peerName })}
                  title={fmt(selected.muted ? t.chat.unmute : t.chat.mute, { name: peerName })}
                  className={`shrink-0 rounded-lg p-2 transition hover:bg-[var(--color-background)] ${
                    selected.muted ? "text-[var(--color-accent)]" : "text-[var(--color-muted)] hover:text-[var(--color-accent)]"
                  }`}
                >
                  {selected.muted ? <BellOff size={18} /> : <Bell size={18} />}
                </button>

                <div className="shrink-0 max-sm:[&_button]:px-2.5 max-sm:[&_button]:text-[0px]">
                  <ChatHandshake conversationId={selected.id} lang={lang} />
                </div>
              </div>

              {error && (
                <div className="m-2 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 sm:m-4 sm:p-4" role="alert">
                  <p className="min-w-0 break-words text-sm">{error(lang)}</p>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label={t.chat.dismiss}
                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {thread ? (
                  <MessageList
                    messages={thread.messages}
                    lang={lang}
                    conversationId={selected.id}
                    hasMore={thread.hasMore}
                    loadingOlder={thread.loadingOlder}
                    isTyping={isPeerTyping}
                    onLoadOlder={() => void loadOlder()}
                    onDelete={(message) => void handleDelete(message)}
                  />
                ) : (
                  <div className="flex flex-1 items-center justify-center text-sm text-[var(--color-muted)]">…</div>
                )}
              </div>

              <div className="min-w-0 shrink-0">
                {selected.blockedByMe || selected.blockedByPeer ? (
                  <div className="flex flex-wrap items-center justify-center gap-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-4 text-center text-sm text-[var(--color-muted)] pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <span>
                      {selected.blockedByMe
                        ? fmt(t.chat.youBlocked, { name: selected.peer.name ?? t.chat.conversation })
                        : t.chat.blockedByPeer}
                    </span>
                    {selected.blockedByMe && (
                      <button
                        type="button"
                        onClick={() => requestBlock(false)}
                        className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-sm font-bold text-[var(--color-accent-dark)] transition hover:bg-[var(--color-accent-soft)]"
                      >
                        {t.chat.unblock}
                      </button>
                    )}
                  </div>
                ) : (
                  <MessageInput
                    key={selected.id}
                    ref={messageInputRef}
                    lang={lang}
                    onSendText={handleSendText}
                    onSendAttachment={handleSendAttachment}
                    onEnsureSpace={ensureSpace}
                    onTyping={handleTypingSignal}
                    onError={(message) => setError(() => message)}
                    listing={shownListing}
                    onRemoveListing={clearAboutListing}
                  />
                )}
              </div>

              {profileOpen && (
                <PeerProfilePanel
                  key={`${selected.id}-${selected.peer.name ?? ""}-${selected.peer.avatarUrl ?? ""}`}
                  conversationId={selected.id}
                  lang={lang}
                  online={selected.peer.online}
                  blockedByMe={selected.blockedByMe}
                  onRequestBlock={requestBlock}
                  onClose={() => setProfileOpen(false)}
                />
              )}
            </>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center p-6 text-[var(--color-muted)]">
              <p>{t.chat.selectToStart}</p>
            </div>
          )}
        </div>
      </div>
      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          description={dialog.description}
          actions={dialog.actions}
          cancelLabel={t.chat.cancel}
          onCancel={() => setDialog(null)}
        />
      )}
      {storagePrompt && (
        <StorageFullDialog
          lang={lang}
          needed={storagePrompt.needed}
          count={storagePrompt.count}
          onSend={() => closeStoragePrompt(true)}
          onCancel={() => closeStoragePrompt(false)}
        />
      )}
    </div>
  );
}

export default Chat;
