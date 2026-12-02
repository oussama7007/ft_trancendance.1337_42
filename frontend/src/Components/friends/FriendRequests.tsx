import { Check, X } from 'lucide-react';
import type { FriendRequests as Requests } from '../../services/friendService';
import type { FriendsTranslations } from '../../translations';
import type { Language } from '../../types';
import { formatDate } from '../../utils/formatDate';
import { Button } from '@/components/ui/button';
import { FriendRow } from './FriendRow';

interface FriendRequestsProps {
  requests: Requests;
  lang: Language;
  t: FriendsTranslations;
  onAccept: (userId: number) => void;
  onReject: (userId: number) => void;
  onCancel: (userId: number) => void;
}

const titleClass = 'mx-2 mt-2 mb-1 text-xs font-bold uppercase tracking-wider text-irent-muted';
const emptyClass = 'mx-2 py-3 text-sm text-irent-muted';

// requests i got and requests i sent
export function FriendRequests({ requests, lang, t, onAccept, onReject, onCancel }: FriendRequestsProps) {
  return (
    <div>
      <p className={titleClass}>{t.received}</p>
      {requests.incoming.length === 0 && <p className={emptyClass}>{t.noReceived}</p>}
      <ul>
        {requests.incoming.map((request) => (
          <FriendRow
            key={request.user.id}
            user={request.user}
            subtitle={`${t.sentOn} ${formatDate(request.sentAt, lang)}`}
          >
            <Button
              size="icon"
              onClick={() => onAccept(request.user.id)}
              aria-label={t.accept}
              title={t.accept}
              className="size-11 shrink-0"
            >
              <Check size={18} />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => onReject(request.user.id)}
              aria-label={t.reject}
              title={t.reject}
              className="size-11 shrink-0 text-irent-muted hover:text-irent-accent"
            >
              <X size={18} />
            </Button>
          </FriendRow>
        ))}
      </ul>

      <p className={`${titleClass} mt-5`}>{t.sent}</p>
      {requests.outgoing.length === 0 && <p className={emptyClass}>{t.noSent}</p>}
      <ul>
        {requests.outgoing.map((request) => (
          <FriendRow
            key={request.user.id}
            user={request.user}
            subtitle={`${t.sentOn} ${formatDate(request.sentAt, lang)}`}
          >
            <Button variant="outline" size="lg" onClick={() => onCancel(request.user.id)} className="shrink-0 px-4">
              {t.cancel}
            </Button>
          </FriendRow>
        ))}
      </ul>
    </div>
  );
}
