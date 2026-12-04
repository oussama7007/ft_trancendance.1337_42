import { useEffect, useState } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, CheckCircle2, Clock, MessageCircle } from 'lucide-react';
import type { Language } from '../../types';
import type { Roommate } from '../../types/roommate';
import { translations } from '../../translations';
import { useChat } from '../../context/chatContextValue';
import { interestService } from '../../services/interestService';
import type { InterestStatus } from '../../services/interestService';
import { ChatApiError } from '../../services/chatService';
import { chatError, type ChatErrorMessage } from '../chat/chatErrorFormatter';
import ConfirmDialog from '../chat/ConfirmDialog';

interface RoommateContactButtonProps {
  lang: Language;
  room: Roommate;
  currentUserId?: number;
  onClose: () => void;
  /** Called once the poster accepted the request, to open that conversation about this house. */
  onOpenChat: (conversationId?: number, listingId?: number) => void;
}

/**
 * Contact button of a roommate post. It works like the listing drawer's Contact button,
 * but sends a ROOMMATE interest request: the poster has to accept it before the chat opens.
 * Mount it with key={room.id} so its state resets when another post opens.
 */
export const RoommateContactButton: React.FC<RoommateContactButtonProps> = ({
  lang,
  room,
  currentUserId,
  onClose,
  onOpenChat,
}) => {
  const navigate = useNavigate();
  const { sentRequests, socket } = useChat();
  const tInterests = translations[lang].chat.interests;
  const t = translations[lang].roommates;

  const listingId = room.listing.id;
  const isSignedIn = currentUserId !== undefined;
  const isMine = isSignedIn && room.listing.ownerId === currentUserId;

  const [storedStatus, setStoredStatus] = useState<InterestStatus | 'NONE'>('NONE');
  const [storedConversationId, setStoredConversationId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [contactError, setContactError] = useState<ChatErrorMessage | null>(null);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);

  // Live updates (the poster accepts or declines) arrive through the chat socket.
  const liveRequest = isMine
    ? undefined
    : sentRequests.find((request) => request.listingId === listingId && request.kind === 'ROOMMATE');
  // ACCEPTED from the server wins: it also means "you already chat with the poster",
  // even while an older roommate request is still pending.
  const requestStatus = storedStatus === 'ACCEPTED' ? 'ACCEPTED' : liveRequest?.status ?? storedStatus;
  const conversationId = (liveRequest?.status === 'ACCEPTED' ? liveRequest.conversationId : null) ?? storedConversationId;

  // A block or unblock in the chat (by either person) changes what Contact can do: ask the server again.
  const [statusVersion, setStatusVersion] = useState(0);
  useEffect(() => {
    if (!socket) return;
    const refresh = () => setStatusVersion((version) => version + 1);
    socket.on('blockChanged', refresh);
    return () => {
      socket.off('blockChanged', refresh);
    };
  }, [socket]);

  useEffect(() => {
    // Visitors have no requests: asking would only answer 401.
    if (!isSignedIn || isMine) return;

    let cancelled = false;
    interestService
      .getStatus(listingId, 'ROOMMATE')
      .then((data) => {
        if (cancelled) return;
        // Known before any click, so Contact never sends a request the server refuses.
        setBlocked(Boolean(data?.blocked));
        if (!data) return;
        setStoredStatus(data.status ?? 'NONE');
        setStoredConversationId(data.conversationId ?? undefined);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [listingId, isSignedIn, isMine, statusVersion]);

  const goTo = (path: string) => {
    setShowLoginPrompt(false);
    onClose();
    navigate(path);
  };

  const handleClick = async () => {
    setContactError(null);

    if (!isSignedIn) {
      setShowLoginPrompt(true);
      return;
    }

    // Accepted only because you already chat with the poster: the request below records
    // this post first (accepted at once), then opens the chat.
    if (requestStatus === 'ACCEPTED' && liveRequest?.status === 'ACCEPTED') {
      onOpenChat(conversationId, listingId);
      return;
    }

    if (requestStatus === 'PENDING') return;

    setLoading(true);
    try {
      const created = await interestService.send(listingId, 'ROOMMATE');
      // Accepted (already talking with the poster): go straight to the chat.
      if (created?.status === 'ACCEPTED' && typeof created.conversationId === 'number') {
        onOpenChat(created.conversationId, listingId);
        return;
      }
      setStoredStatus(created?.status === 'ACCEPTED' ? 'ACCEPTED' : 'PENDING');
      if (typeof created?.conversationId === 'number') {
        setStoredConversationId(created.conversationId);
      }
    } catch (err) {
      if (err instanceof ChatApiError && err.status === 401) {
        goTo('/signin');
        return;
      }
      if (err instanceof ChatApiError && err.code === 'BLOCKED') {
        setBlocked(true);
        return;
      }
      setContactError(() => chatError(err, 'sendError'));
    } finally {
      setLoading(false);
    }
  };

  if (isMine) {
    return (
      <p className="w-full py-3 px-5 rounded-2xl text-sm font-black text-center bg-(--color-accent-soft) text-(--color-accent)">
        {translations[lang].homePage.yourListing}
      </p>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading || requestStatus === 'PENDING' || blocked}
        className={`w-full flex items-center justify-center gap-2 font-black py-3 rounded-2xl transition cursor-pointer ${
          blocked
            ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
            : requestStatus === 'PENDING'
            ? 'bg-amber-500 text-white cursor-not-allowed'
            : requestStatus === 'ACCEPTED'
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
            : 'bg-(--color-accent) hover:bg-(--color-accent-dark) text-white'
        }`}
      >
        {blocked ? (
          <>
            <Ban className="w-4 h-4" />
            {tInterests.blockedButton}
          </>
        ) : requestStatus === 'PENDING' ? (
          <>
            <Clock className="w-4 h-4 animate-pulse" />
            {tInterests.pendingOwner}
          </>
        ) : requestStatus === 'ACCEPTED' ? (
          <>
            <CheckCircle2 className="w-4 h-4" />
            {tInterests.chatUnlocked}
          </>
        ) : requestStatus === 'REJECTED' ? (
          <>
            <MessageCircle className="w-4 h-4" />
            {tInterests.askAgain}
          </>
        ) : (
          <>
            <MessageCircle className="w-4 h-4" />
            {t.contact}
          </>
        )}
      </button>

      {(blocked || contactError) && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {blocked ? tInterests.blockedContact : contactError?.(lang)}
        </p>
      )}

      {showLoginPrompt && (
        <ConfirmDialog
          title={tInterests.loginRequiredTitle}
          description={tInterests.loginRequiredText}
          actions={[
            { label: tInterests.loginRequiredSignIn, tone: 'primary', onSelect: () => goTo('/signin') },
            { label: tInterests.loginRequiredSignUp, onSelect: () => goTo('/signup') },
          ]}
          cancelLabel={tInterests.loginRequiredCancel}
          onCancel={() => setShowLoginPrompt(false)}
        />
      )}
    </>
  );
};
