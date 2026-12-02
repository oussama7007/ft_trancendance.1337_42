
import {
    LayoutDashboard,
    MessageCircle,
    Settings,
    UserRound,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useChat } from '../../context/chatContextValue';



import type { ProfileTranslations } from '../../translations';

interface ProfileSidebarProps {
    t: ProfileTranslations['sidebar'];
    children?: ReactNode;
}

const navigationItems = [
    { key: 'dashboard', path: '/dashboard', icon: LayoutDashboard },
    { key: 'settings', path: '/settings', icon: Settings },
    { key: 'profile', path: '/profile', icon: UserRound },
    { key: 'messages', path: '/chat', icon: MessageCircle },
] as const;

export function ProfileSidebar({t, children} : ProfileSidebarProps) {
    const { unreadTotal } = useChat();

    return (
        <aside className="h-fit rounded-2xl border border-(--color-border) bg-(--color-surface) p-2 shadow-sm">
            <nav
                aria-label={t.navigation}
                className="flex flex-row justify-around gap-1 md:flex-col md:justify-start"
            >
                {navigationItems.map((item) => {
                    const Icon = item.icon;
                    const label = t[item.key];
                    const isChat = item.path === '/chat';
                    const unread = isChat ? unreadTotal : 0;

                    return (
                        <NavLink
                            key={item.key}
                            to={item.path}
                            end
                            title={label}
                            aria-label={unread > 0 ? `${label} (${unread})` : label}
                            // From lg up the navbar shows its own chat link, so this one is hidden to avoid two chat buttons.
                            className={({ isActive }) =>
                                `relative flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${isChat ? 'lg:hidden' : ''} ${
                                    isActive
                                        ? 'bg-(--color-accent-soft) text-(--color-accent)'
                                        : 'text-(--color-primary) hover:bg-(--color-background) hover:text-(--color-accent)'
                                }`
                            }
                        >
                            <Icon size={22} strokeWidth={1.9} />
                            {/* Same badge as the navbar's chat link (this whole button only shows below lg). */}
                            {unread > 0 && (
                                <span
                                    aria-hidden="true"
                                    className="absolute -top-1 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white ring-2 ring-(--color-surface)"
                                >
                                    {unread > 99 ? '99+' : unread}
                                </span>
                            )}
                        </NavLink>
                    );
                })}

                {children}
            </nav>
        </aside>
    );
}
