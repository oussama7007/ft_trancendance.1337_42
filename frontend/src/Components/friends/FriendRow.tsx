import type { ReactNode } from 'react';
import type { FriendUser } from '../../services/friendService';
import { getAvatarUrl } from '../../services/profile';

interface FriendRowProps {
  user: FriendUser;
  subtitle?: string;
  online?: boolean;
  statusText?: string;
  children?: ReactNode;
}

// one person in a list
export function FriendRow({ user, subtitle, online, statusText, children }: FriendRowProps) {
  const avatar = getAvatarUrl(user.avatarUrl);

  return (
    <li className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
      <div className="relative h-11 w-11 shrink-0">
        {avatar ? (
          <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-11 w-11 rounded-full object-cover" />
        ) : (
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-irent-accent-soft font-bold text-irent-primary">
            {user.firstName[0]}
            {user.lastName[0]}
          </div>
        )}
        {online !== undefined && (
          <span
            role="img"
            aria-label={statusText}
            title={statusText}
            className={`absolute end-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-irent-surface ${
              online ? 'bg-irent-success' : 'bg-irent-muted'
            }`}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-(--color-text)">
          {user.firstName} {user.lastName}
        </p>
        {subtitle && <p className="truncate text-sm text-(--color-muted)">{subtitle}</p>}
      </div>

      {children}
    </li>
  );
}
