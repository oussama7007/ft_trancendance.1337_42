import { useEffect } from 'react';
import type React from 'react';
import { MapPin } from 'lucide-react';
import type { Language } from '../../types';
import type { Roommate } from '../../types/roommate';
import { recordListingView } from '../../api/analytics';
import { translations } from '../../translations';
import { Dialog } from '../ui/dialog';
import { FriendRow } from '../friends/FriendRow';
import { RoommateContactButton } from './RoommateContactButton';

interface RoommateDetailsModalProps {
  lang: Language;
  room: Roommate | null;
  currentUserId?: number;
  onClose: () => void;
  /** Opens the chat once the poster accepted the roommate request. */
  onContact: (conversationId?: number, listingId?: number) => void;
}

export const RoommateDetailsModal: React.FC<RoommateDetailsModalProps> = ({ lang, room, currentUserId, onClose, onContact }) => {
  const viewedListingId = room?.listing.id;
  const isSignedIn = currentUserId !== undefined;
  const isMine = room?.listing.ownerId === currentUserId;

  useEffect(() => {
    if (viewedListingId !== undefined && isSignedIn && !isMine) {
      void recordListingView(viewedListingId);
    }
  }, [viewedListingId, isSignedIn, isMine]);

  if (!room) {
    return null;
  }

  const t = translations[lang].roommates;
  const { listing } = room;
  const genderLabels = { any: t.anyone, male: t.men, female: t.women };

  const rows = [
    { label: t.placesLeft, value: room.placesLeft },
    { label: t.whoCanJoin, value: genderLabels[room.genderPreference] },
    { label: t.bedrooms, value: listing.bedrooms },
    { label: t.wifi, value: listing.hasWifi ? t.yes : t.no },
  ];

  return (
    <Dialog open title={listing.title[lang]} closeLabel={translations[lang].homePage.close} onClose={onClose}>
      <div className="flex gap-2 overflow-x-auto mb-4">
        {(listing.images ?? []).map((image) => (
          <img key={image} src={image} alt={listing.title[lang]} className="h-40 rounded-2xl object-cover" />
        ))}
      </div>

      {listing.video && <video src={listing.video} controls className="w-full rounded-2xl mb-4" />}

      <p className="text-sm text-gray-500 font-bold flex items-center gap-1 mb-3">
        <MapPin className="w-4 h-4 text-red-500" />
        {listing.districtEnFr} - {listing.city[lang]}
      </p>

      <p className="text-2xl font-black text-(--color-accent) mb-4">
        {room.monthlyShare} {translations[lang].homePage.currency} <span className="text-sm font-bold text-gray-500">{t.perPersonMonth}</span>
      </p>

      <p className="text-sm text-gray-700 mb-4">{listing.description[lang]}</p>

      <ul className="mb-4">
        {room.owner && <FriendRow user={room.owner} subtitle={t.owner} />}
        {room.members.map((member) => (
          <FriendRow key={member.id} user={member} subtitle={t.member} />
        ))}
      </ul>

      <dl className="space-y-3 border-t border-gray-100 pt-4 mb-5">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 text-sm">
            <dt className="text-gray-500 font-bold">{row.label}</dt>
            <dd className="text-gray-900 font-black text-end">{row.value}</dd>
          </div>
        ))}
      </dl>

      <RoommateContactButton
        key={room.id}
        lang={lang}
        room={room}
        currentUserId={currentUserId}
        onClose={onClose}
        onOpenChat={onContact}
      />
    </Dialog>
  );
};
