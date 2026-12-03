import { useState } from 'react';
import { MessageCircle, UserMinus } from 'lucide-react';
import type { Friend } from '../../services/friendService';
import type { FriendsTranslations } from '../../translations';
import type { Language } from '../../types';
import { formatDate } from '../../utils/formatDate';
import { Button } from '@/Components/ui/button';
import { FriendRow } from './FriendRow';

interface FriendListProps
{
  friends: Friend[];
  lang: Language;
  t: FriendsTranslations;
  onRemove: (userId: number) => void;
  // friends in this list are never blocked (a block hides them), so all of them can be messaged
  onChat: (userId: number) => void;
  onFindPeople: () => void;
}

// my friends list
export function FriendList({ friends, lang, t, onRemove, onChat, onFindPeople }: FriendListProps)
{
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  // removes the friend after confirming
  function remove(userId: number)
  {
    setConfirmingId(null);
    onRemove(userId);
  }

  if (friends.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="font-bold text-irent-primary">{t.noFriends}</p>
        <p className="mt-1 mb-4 text-sm text-irent-muted">{t.noFriendsHint}</p>
        <Button size="lg" onClick={onFindPeople}>
          {t.tabFind}
        </Button>
      </div>
    );
  }

  return (
    <ul>
      {friends.map((friend) => {
        const isConfirming = confirmingId === friend.user.id;

        return (
          <FriendRow
            key={friend.user.id}
            user={friend.user}
            online={friend.online}
            statusText={friend.online ? t.online : t.offline}
            subtitle={isConfirming ? t.removeQuestion : `${t.since} ${formatDate(friend.since, lang)}`}
          >
            {isConfirming ? (
              <>
                <Button variant="destructive" onClick={() => remove(friend.user.id)} className="shrink-0 px-3">
                  {t.removeYes}
                </Button>
                <Button variant="outline" onClick={() => setConfirmingId(null)} className="shrink-0 px-3">
                  {t.cancel}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onChat(friend.user.id)}
                  aria-label={`${t.openChat} ${friend.user.firstName} ${friend.user.lastName}`}
                  title={t.openChat}
                  className="size-11 shrink-0 text-irent-muted hover:text-irent-accent"
                >
                  <MessageCircle size={18} />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setConfirmingId(friend.user.id)}
                  aria-label={t.remove}
                  title={t.remove}
                  className="size-11 shrink-0 text-irent-muted hover:text-irent-accent"
                >
                  <UserMinus size={18} />
                </Button>
              </>
            )}
          </FriendRow>
        );
      })}
    </ul>
  );
}
