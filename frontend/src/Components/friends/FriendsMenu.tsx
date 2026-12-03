import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, X } from 'lucide-react';
import { useFriends } from '../../hooks/useFriends';
import { translations } from '../../translations';
import type { Language } from '../../types';
import { Alert } from '@/Components/ui/alert';
import { Button } from '@/Components/ui/button';
import { FindPeople } from './FindPeople';
import { FriendList } from './FriendList';
import { FriendRequests } from './FriendRequests';

type Tab = 'friends' | 'requests' | 'find';

interface FriendsMenuProps
{
  lang: Language;
}

// friends icon and its panel
export function FriendsMenu({ lang }: FriendsMenuProps)
{
  const t = translations[lang].friends;
  const { friends, requests, failed, sendRequest, acceptRequest, rejectRequest, cancelRequest, removeFriend, openChat } =
    useFriends();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('friends');

  const requestCount = requests.incoming.length;
  const tabs = [
    { key: 'friends', label: t.tabFriends, count: 0 },
    { key: 'requests', label: t.tabRequests, count: requestCount },
    { key: 'find', label: t.tabFind, count: 0 },
  ] as const;

  return (
    <div className="relative">
      <Button
        variant={open ? 'secondary' : 'ghost'}
        size="icon"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t.title}
        title={t.title}
        className="relative size-12 hover:text-irent-accent"
      >
        <Users size={22} strokeWidth={1.9} />
        {requestCount > 0 && (
          <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-irent-surface bg-irent-accent px-1 text-[11px] font-bold text-irent-text">
            {requestCount}
          </span>
        )}
      </Button>

      {open && (
        <section
          aria-label={t.title}
          className="fixed inset-x-3 top-24 bottom-3 z-30 flex flex-col rounded-[20px] border border-irent-border bg-irent-surface shadow-xl shadow-irent-primary/20 md:absolute md:inset-auto md:start-[calc(100%+24px)] md:top-0 md:max-h-[640px] md:w-[380px]"
        >
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-irent-accent-soft text-irent-accent">
                <Users size={19} />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-irent-primary">{t.title}</h2>
                <p className="text-sm text-irent-muted">
                  {t.count.replace('{count}', String(friends.length))}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label={t.close} className="size-11 text-irent-muted">
              <X size={20} />
            </Button>
          </div>

          <div role="tablist" className="mx-4 flex gap-1 rounded-2xl bg-irent-background p-1">
            {tabs.map((item) => (
              <Button
                key={item.key}
                variant="ghost"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`flex-1 gap-1.5 px-1 font-bold ${
                  tab === item.key ? 'bg-irent-surface text-irent-primary shadow-sm hover:bg-irent-surface' : 'text-irent-muted'
                }`}
              >
                {item.label}
                {item.count > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-irent-accent px-1.5 text-[11px] text-irent-text">
                    {item.count}
                  </span>
                )}
              </Button>
            ))}
          </div>

          {failed && (
            <Alert variant="danger" className="mx-4 mt-3">
              {failed === 'blocked' ? t.blockedError : failed === 'blockedChat' ? t.blockedChat : t.error}
            </Alert>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4">
            {tab === 'friends' && (
              <FriendList
                friends={friends}
                lang={lang}
                t={t}
                onRemove={removeFriend}
                onChat={async (userId) => {
                  const conversationId = await openChat(userId);
                  if (!conversationId) return;
                  setOpen(false);
                  navigate(`/chat?conversationId=${conversationId}`);
                }}
                onFindPeople={() => setTab('find')}
              />
            )}
            {tab === 'requests' && (
              <FriendRequests
                requests={requests}
                lang={lang}
                t={t}
                onAccept={acceptRequest}
                onReject={rejectRequest}
                onCancel={cancelRequest}
              />
            )}
            {tab === 'find' && (
              <FindPeople
                t={t}
                requests={requests}
                onAdd={sendRequest}
                onCancel={cancelRequest}
                onAccept={acceptRequest}
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
