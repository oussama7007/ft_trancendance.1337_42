import { useEffect, useState } from 'react';
import { Ban, Check, Clock, Search, UserCheck, UserPlus } from 'lucide-react';
import { searchUsers } from '../../services/friendService';
import type { FriendRequests, FriendshipStatus, SearchResult } from '../../services/friendService';
import type { FriendsTranslations } from '../../translations';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { FriendRow } from './FriendRow';

type Action = (userId: number) => Promise<FriendshipStatus | null>;

interface FindPeopleProps {
  t: FriendsTranslations;
  requests: FriendRequests;
  onAdd: Action;
  onCancel: Action;
  onAccept: Action;
}

// search users by name
export function FindPeople({ t, requests, onAdd, onCancel, onAccept }: FindPeopleProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const text = query.trim();

  useEffect(() => {
    if (text.length < 2) {
      return;
    }

    let ignore = false;
    const timer = setTimeout(async () => {
      try {
        const data = await searchUsers(text);
        if (!ignore) setResults(data);
      } catch {
        if (!ignore) setResults([]);
      }
    }, 300);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [text, requests]);

  // runs the action and updates that person
  async function handle(action: Action, userId: number) {
    const status = await action(userId);
    if (status) {
      setResults((current) =>
        current.map((result) => (result.user.id === userId ? { ...result, status } : result)),
      );
    }
  }

  // button for each status
  function renderButton(result: SearchResult) {
    const id = result.user.id;

    // one of us blocked the other in the chat: no request can be sent or accepted
    if (result.blocked && (result.status === 'none' || result.status === 'pending_received')) {
      return (
        <Badge variant="outline" title={t.blockedHint} className="h-10 shrink-0 gap-1.5 rounded-xl px-3 text-sm text-irent-muted">
          <Ban size={16} /> {t.blocked}
        </Badge>
      );
    }
    if (result.status === 'none') {
      return (
        <Button onClick={() => handle(onAdd, id)} className="shrink-0 px-3">
          <UserPlus size={16} /> {t.add}
        </Button>
      );
    }
    if (result.status === 'pending_sent') {
      return (
        <Button variant="outline" onClick={() => handle(onCancel, id)} title={t.cancel} className="shrink-0 px-3">
          <Clock size={16} /> {t.pending}
        </Button>
      );
    }
    if (result.status === 'pending_received') {
      return (
        <Button variant="secondary" onClick={() => handle(onAccept, id)} className="shrink-0 px-3">
          <Check size={16} /> {t.accept}
        </Button>
      );
    }
    return (
      <Badge variant="success" className="h-10 shrink-0 gap-1.5 rounded-xl px-3 text-sm">
        <UserCheck size={16} /> {t.isFriend}
      </Badge>
    );
  }

  return (
    <div>
      <label htmlFor="friend-search" className="mx-2 mt-2 mb-1 block text-xs font-bold uppercase tracking-wider text-irent-muted">
        {t.searchLabel}
      </label>
      <div className="relative mx-1">
        <Search size={18} className="absolute start-3.5 top-3 text-irent-muted" />
        <Input
          id="friend-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.searchPlaceholder}
          className="ps-10"
        />
      </div>

      {text.length < 2 && <p className="mx-2 py-3 text-sm text-irent-muted">{t.typeMore}</p>}
      {text.length >= 2 && results.length === 0 && <p className="mx-2 py-3 text-sm text-irent-muted">{t.noResults}</p>}
      {text.length >= 2 && (
        <ul className="mt-1">
          {results.map((result) => (
            <FriendRow key={result.user.id} user={result.user}>
              {renderButton(result)}
            </FriendRow>
          ))}
        </ul>
      )}
    </div>
  );
}
