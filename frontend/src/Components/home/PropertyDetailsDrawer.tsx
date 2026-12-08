import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  X,
  MapPin,
  Wallet,
  MessageCircle,
  Home,
  Clock,
  CheckCircle2,
  Ban,
  FileText,
  Video as VideoIcon,
  Trash2,
} from 'lucide-react';
import type { Language, Listing } from '../../types';
import { ImageSlider, getListingImages } from '../ImageSlider';
import { useChat } from '../../context/chatContextValue';
import { translations } from '../../translations';
import { ChatApiError } from '../../services/chatService';
import { interestService, type InterestStatus } from '../../services/interestService';
import { chatError, type ChatErrorMessage } from '../chat/chatErrorFormatter';
import { recordListingView } from '../../api/analytics';
import ConfirmDialog from '../chat/ConfirmDialog';
import { deleteListing } from '../../api/myListings';
import { ApiError } from '../../api/apiError';
import { API_URL } from '../../config';
import { Avatar } from '@/Components/ui/avatar';
import { getAvatarUrl } from '../../services/profile';
import { getUserProfile } from '../../services/userService';

interface PropertyDetailsDrawerProps {
  item: Listing | null;
  lang: Language;

  title: string;
  contactLabel: string;
  locationLabel: string;
  ownerLabel: string;
  currentUserId?: number;
  yourListingLabel: string;
  priceLabel: string;
  perMonthLabel: string;
  descriptionLabel: string;
  closeLabel: string;

  onClose: () => void;
  /** Opens the chat with the owner; listingId lets the send bar show this house. */
  onContact: (conversationId?: number, listingId?: number) => void;
  onDeleted?: (listingId: number) => void;
}

export const PropertyDetailsDrawer: React.FC<PropertyDetailsDrawerProps> = ({
  item,
  lang,
  title,
  locationLabel,
  ownerLabel,
  currentUserId,
  yourListingLabel,
  priceLabel,
  perMonthLabel,
  descriptionLabel,
  contactLabel,
  closeLabel,
  onClose,
  onContact,
  onDeleted,
}) => {
  const navigate = useNavigate();
  const isMine = item !== null && item.ownerId === currentUserId;

  const tInterests = translations[lang].chat.interests;
  const { sentRequests, socket } = useChat();
  // The status the server gave, remembered with its listing so another listing never shows it.
  const [stored, setStored] = useState<{ listingId: number; status: InterestStatus | 'NONE'; conversationId?: number } | null>(null);
  const storedForItem = item !== null && stored?.listingId === item.id ? stored : null;
  const storedStatus = storedForItem?.status ?? 'NONE';
  const storedConversationId = storedForItem?.conversationId;
  const setRequestStatus = (status: InterestStatus | 'NONE', conversationId?: number) => {
    if (item) setStored({ listingId: item.id, status, conversationId });
  };
  const liveRequest = item && !isMine
    ? sentRequests.find((request) => request.listingId === item.id && request.kind !== 'ROOMMATE')
    : undefined;

  const requestStatus = storedStatus === 'ACCEPTED' ? 'ACCEPTED' : liveRequest?.status ?? storedStatus;
  const conversationId = (liveRequest?.status === 'ACCEPTED' ? liveRequest.conversationId : null) ?? storedConversationId;
  const [loading, setLoading] = useState<boolean>(false);
  // Both are remembered per listing, so they reset by themselves when another listing opens.
  const [contactErrorFor, setContactErrorFor] = useState<{ listingId: number; message: ChatErrorMessage } | null>(null);
  const [blockedListingId, setBlockedListingId] = useState<number | null>(null);
  const blocked = item !== null && blockedListingId === item.id;
  const contactError = item !== null && contactErrorFor?.listingId === item.id ? contactErrorFor.message : null;
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  const itemId = item?.id;
  useEffect(() => {
    if (itemId === undefined || isMine || currentUserId === undefined) return;

    let cancelled = false;

    interestService
      .getStatus(itemId, 'LISTING')
      .then((data) => {
        if (cancelled) return;
        setStored({
          listingId: itemId,
          status: data?.status ?? 'NONE',
          conversationId: typeof data?.conversationId === 'number' ? data.conversationId : undefined,
        });
        // Known before any click, so Contact never sends a request the server refuses.
        setBlockedListingId((previous) => (data?.blocked ? itemId : previous === itemId ? null : previous));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [itemId, isMine, currentUserId, statusVersion]);

  // the owner avatar for the owner row
  const [ownerAvatar, setOwnerAvatar] = useState<{ ownerId: number; url: string | null } | null>(null);
  const ownerId = item?.ownerId;
  const ownerAvatarUrl = ownerAvatar && ownerAvatar.ownerId === ownerId ? ownerAvatar.url : null;
  useEffect(() => {
    if (ownerId === undefined || currentUserId === undefined) return;

    let cancelled = false;
    getUserProfile(ownerId)
      .then((profile) => {
        if (!cancelled) setOwnerAvatar({ ownerId, url: profile.avatarUrl });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [ownerId, currentUserId]);

  const viewedListingId = item?.id;
  const isSignedIn = currentUserId !== undefined;
  useEffect(() => {
    if (viewedListingId !== undefined && isSignedIn && !isMine) {
      void recordListingView(viewedListingId);
    }
  }, [viewedListingId, isSignedIn, isMine]);

  if (!item) {
    return null;
  }

  const propertyTitle = item.title[lang];
  const city = item.city[lang];
  const description = item.description?.[lang]?.trim();
  const tHome = translations[lang].homePage;

  const handleDeleteConfirmed = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteListing(item.id);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (status !== 404) {
        setShowDeleteConfirm(false);
        setDeleteError(status === 409 ? tHome.deleteListingHasReviews : tHome.deleteListingError);
        setDeleting(false);
        return;
      }
    }
    setDeleting(false);
    setShowDeleteConfirm(false);
    onClose();
    onDeleted?.(item.id);
  };

  const goToSignIn = () => {
    onClose();
    navigate('/signin');
  };

  const setContactError = (message: ChatErrorMessage | null) =>
    setContactErrorFor(message ? { listingId: item.id, message } : null);

  const handleContactClick = async () => {
    setContactError(null);

    if (currentUserId === undefined) {
      setShowLoginPrompt(true);
      return;
    }

    // Accepted for this listing: open the chat. Accepted only because you already chat with the owner:
    // the request below records this listing first (accepted at once), then opens the chat.
    if (requestStatus === 'ACCEPTED' && liveRequest?.status === 'ACCEPTED') {
      const targetConversationId = conversationId;
      onClose();
      onContact(targetConversationId, item.id);
      return;
    }

    if (requestStatus === 'PENDING') {
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/chat/interest-requests`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          listingId: item.id,
        }),
      });

      if (res.ok) {
        const created = await res.json().catch(() => null);
        // Accepted (already talking with this owner): go straight to the chat.
        if (created?.status === 'ACCEPTED' && typeof created.conversationId === 'number') {
          onClose();
          onContact(Number(created.conversationId), item.id);
          return;
        }
        setRequestStatus('PENDING');
        return;
      }

      if (res.status === 401) {
        goToSignIn();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
      if (data.code === 'BLOCKED') {
        setBlockedListingId(item.id);
        return;
      }
      setContactError(chatError(new ChatApiError(data.message ?? '', res.status, data.code), 'sendError'));
    } catch (err) {
      setContactError(chatError(err, 'sendError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none">
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px] pointer-events-auto cursor-default"
      />

      {/* Drawer */}
      <aside
        className="
          absolute top-0 bottom-0 start-0
          w-full max-w-[430px]
          bg-white shadow-2xl
          overflow-y-auto
          pointer-events-auto
        "
      >
        {/* Header */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-gray-100 px-5 py-4 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.15em] text-(--color-accent)">
              iRent
            </p>
                  <h2 className="text-lg font-black text-(--color-primary)" title={title}>
          {title.length > 40 ? title.slice(0, 40) + '…' : title}
        </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 shrink-0 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition cursor-pointer"
            aria-label={closeLabel}
          >
            <X className="w-4 h-4 text-gray-700" />
          </button>
        </div>

        {/* Image */}
        <div className="relative h-64 bg-gray-100 overflow-hidden">
          <ImageSlider
            key={item.id}
            images={getListingImages(item)}
            alt={propertyTitle}
            previousLabel={translations[lang].homePage.previousImage}
            nextLabel={translations[lang].homePage.nextImage}
            fallback={
              <div className="w-full h-full flex items-center justify-center">
                <Home className="w-16 h-16 text-gray-300" />
              </div>
            }
          />

          {/* Price */}
          <div className="absolute bottom-4 start-4 bg-white rounded-xl px-4 py-2.5 shadow-lg">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-(--color-accent)" />

              <span className="text-base font-black text-(--color-primary)">
                {item.price}
              </span>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5">
          {/* Title */}
          <h3 className="text-xl font-black text-(--color-primary) break-words">
            {propertyTitle}
          </h3>

          {/* Location */}
          {city && (
            <div className="flex items-start gap-3 mt-4">
              <div className="w-10 h-10 rounded-xl bg-(--color-accent-soft) flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-(--color-accent)" />
              </div>

              <div>
                <p className="text-[11px] font-bold text-gray-400">
                  {locationLabel}
                </p>

                <p className="text-xs font-semibold text-gray-500">
                  {city}
                </p>
              </div>
            </div>
          )}

          {/* Description */}
          {description && (
            <div className="flex items-start gap-3 mt-5">
              <div className="w-10 h-10 rounded-xl bg-(--color-accent-soft) flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-(--color-accent)" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-gray-400">
                  {descriptionLabel}
                </p>

                <p className="text-xs font-semibold leading-5 text-gray-500 whitespace-pre-line break-words">
                  {description}
                </p>
              </div>
            </div>
          )}

          {/* Video */}
          {item.video && (
            <div className="mt-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-(--color-accent-soft) flex items-center justify-center shrink-0">
                  <VideoIcon className="w-4 h-4 text-(--color-accent)" />
                </div>
                <p className="text-[11px] font-bold text-gray-400">{tHome.videoLabel}</p>
              </div>
              <video
                key={item.video}
                src={item.video}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-64 rounded-xl bg-black"
              />
            </div>
          )}

          {/* Owner */}
          <Link to={`/users/${item.ownerId}`} className="mt-5 flex w-fit items-center gap-3 hover:text-irent-accent">
            <Avatar
              src={getAvatarUrl(ownerAvatarUrl)}
              alt={item.ownerName}
              fallback={item.ownerName.charAt(0).toUpperCase()}
              className="w-10 h-10 text-sm"
            />
            <div>
              <p className="text-[11px] font-bold text-gray-400">{ownerLabel}</p>
              <p className="text-xs font-semibold text-gray-700 hover:text-irent-accent">{item.ownerName}</p>
            </div>
          </Link>

          {/* Price information */}
          <div className="mt-5 p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm">
                <Wallet className="w-4 h-4 text-(--color-accent)" />
              </div>

              <div>
                <p className="text-[11px] font-bold text-gray-400">
                  {priceLabel}
                </p>

                <p className="text-base font-black text-(--color-primary)">
                  {item.price} {perMonthLabel}
                </p>
              </div>
            </div>
          </div>

          {/* Contact / Request Button (hidden on the user's own listing) */}
          {isMine ? (
            <>
              <p className="w-full mt-6 py-3.5 px-5 rounded-xl text-sm font-black text-center bg-(--color-accent-soft) text-(--color-accent)">
                {yourListingLabel}
              </p>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setShowDeleteConfirm(true);
                }}
                disabled={deleting}
                className="w-full mt-3 py-3 px-5 rounded-xl text-sm font-black flex items-center justify-center gap-2 text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {tHome.deleteListing}
              </button>
              {deleteError && (
                <p role="alert" className="mt-2 text-center text-xs font-bold text-red-500">
                  {deleteError}
                </p>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleContactClick}
              disabled={loading || requestStatus === 'PENDING' || blocked}
              className={`w-full mt-6 py-3.5 px-5 rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer ${
                blocked
                  ? 'bg-gray-300 text-gray-600 cursor-not-allowed shadow-none'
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
                  {contactLabel}
                </>
              )}
            </button>
          )}

          {!isMine && (blocked || contactError) && (
            <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {blocked ? tInterests.blockedContact : contactError?.(lang)}
            </p>
          )}
        </div>
      </aside>

      {showLoginPrompt && (
        <div className="pointer-events-auto">
          <ConfirmDialog
            title={tInterests.loginRequiredTitle}
            description={tInterests.loginRequiredText}
            actions={[
              {
                label: tInterests.loginRequiredSignIn,
                tone: 'primary',
                onSelect: () => {
                  setShowLoginPrompt(false);
                  onClose();
                  navigate('/signin');
                },
              },
              {
                label: tInterests.loginRequiredSignUp,
                onSelect: () => {
                  setShowLoginPrompt(false);
                  onClose();
                  navigate('/signup');
                },
              },
            ]}
            cancelLabel={tInterests.loginRequiredCancel}
            onCancel={() => setShowLoginPrompt(false)}
          />
        </div>
      )}

      {showDeleteConfirm && (
        <div className="pointer-events-auto">
          <ConfirmDialog
            title={tHome.deleteListingTitle}
            description={tHome.deleteListingText}
            actions={[
              {
                label: tHome.deleteListing,
                tone: 'danger',
                onSelect: () => {
                  if (!deleting) void handleDeleteConfirmed();
                },
              },
            ]}
            cancelLabel={tHome.deleteListingCancel}
            onCancel={() => setShowDeleteConfirm(false)}
          />
        </div>
      )}
    </div>
  );
};