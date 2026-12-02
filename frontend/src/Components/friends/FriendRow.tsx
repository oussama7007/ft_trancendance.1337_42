import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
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
  const name = `${user.firstName} ${user.lastName}`;

  return (
    <li className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
      <Link to={`/users/${user.id}`} className="flex min-w-0 flex-1 items-center gap-3 text-irent-text hover:text-irent-accent">
        <div className="relative shrink-0">
          <Avatar
            src={getAvatarUrl(user.avatarUrl)}
            alt={name}
            fallback={`${user.firstName[0]}${user.lastName[0]}`}
            className="h-11 w-11 bg-irent-accent-soft"
          />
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
          <p className="truncate font-bold">{name}</p>
          {subtitle && <p className="truncate text-sm text-irent-muted">{subtitle}</p>}
        </div>
      </Link>

      {children}
    </li>
  );
}
