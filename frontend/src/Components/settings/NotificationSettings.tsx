import { useState } from 'react';
import { Bell } from 'lucide-react';
import { AccountSection } from '../shared/AccountSection';
import type { Language } from '../../types';
import { translations } from '../../translations';
import { useChat } from '../../context/chatContextValue';

interface Props {
    lang: Language;
}

// Turns desktop (browser) notifications on or off at any time.
// Turning them on asks the browser for permission the first time.
export function NotificationSettings({ lang }: Props) {
    const t = translations[lang].chat.notificationSettings;
    const { desktopNotifications, setDesktopNotifications } = useChat();
    const [busy, setBusy] = useState(false);

    const isOn = desktopNotifications === 'on';
    const canToggle = desktopNotifications === 'on' || desktopNotifications === 'off';

    async function toggle() {
        setBusy(true);
        try {
            await setDesktopNotifications(!isOn);
        } finally {
            setBusy(false);
        }
    }

    return (
        <AccountSection title={t.title} icon={Bell}>
            <div className="mt-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <p id="desktop-notifications-label" className="text-sm font-semibold text-irent-primary">
                        {t.desktopTitle}
                    </p>
                    <p id="desktop-notifications-help" className="mt-1 text-xs leading-5 text-irent-muted">
                        {t.desktopHelp}
                    </p>
                </div>

                <button
                    type="button"
                    role="switch"
                    aria-checked={isOn}
                    aria-labelledby="desktop-notifications-label"
                    aria-describedby="desktop-notifications-help"
                    disabled={!canToggle || busy}
                    onClick={() => void toggle()}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        isOn ? 'bg-irent-accent' : 'bg-gray-300'
                    }`}
                >
                    <span className="sr-only">{isOn ? t.on : t.off}</span>
                    <span
                        aria-hidden="true"
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            isOn ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
                        }`}
                    />
                </button>
            </div>

            {desktopNotifications === 'blocked' && (
                <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                    {t.blocked}
                </p>
            )}
            {desktopNotifications === 'unsupported' && (
                <p role="status" className="mt-3 rounded-xl bg-gray-50 p-3 text-xs leading-5 text-irent-muted">
                    {t.unsupported}
                </p>
            )}

            <p className="mt-4 border-t border-gray-100 pt-3 text-xs leading-5 text-irent-muted">
                {t.muteHelp}
            </p>
        </AccountSection>
    );
}
