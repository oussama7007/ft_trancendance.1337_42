

import { UserRound } from 'lucide-react';

import type { Language, User } from '../types';
import { translations } from '../translations';
import { EmailChangeSettings } from '../Components/settings/EmailChangeSettings';

import { ProfileSidebar } from '../Components/profile/ProfileSidebar';
import { FriendsMenu } from '../Components/friends/FriendsMenu';
import { AccountSection } from '../Components/shared/AccountSection';
import { SecuritySettings } from '../Components/settings/SecuritySettings';

import { GoogleAccountSettings } from '../Components/settings/GoogleAccountSettings';
import { NotificationSettings } from '../Components/settings/NotificationSettings';
import { ChatStorageSettings } from '../Components/settings/ChatStorageSettings';
import { EditableNameField } from '../Components/settings/EditableNameField';
import { updateMyProfile } from '../services/profile';

interface SettingsPageProps {
    user: User;
    lang: Language;
    onUserUpdated: (user: Partial<User>) => void;
}

export function SettingsPage({
    user,
    lang,
    onUserUpdated,
}: SettingsPageProps) {
    const t = translations[lang].settings;
    const sidebarT = translations[lang].profile.sidebar;

    const notAvailable = t.account.notAvailable;

    async function saveName(field: 'firstName' | 'lastName', value: string) {
        onUserUpdated(await updateMyProfile({ [field]: value }));
    }

    return (
        <main
            lang={lang}
            className="min-h-[65vh] bg-irent-background px-4 py-5 md:px-8 lg:py-7"
        >
            <div className="mx-auto grid w-full grid-cols-1 items-start gap-4 md:grid-cols-[72px_minmax(0,1fr)] md:gap-5 lg:gap-6">
                <ProfileSidebar t={sidebarT}>
                    <FriendsMenu lang={lang} />
                </ProfileSidebar>

                <div className="min-w-0">
                    <header className="mb-5">
                        <h1 className="text-2xl font-bold text-irent-primary">
                            {t.title}
                        </h1>

                        <p className="mt-1 text-sm text-irent-muted">
                            {t.description}
                        </p>
                    </header>

                    <div className="flex flex-col gap-5">
                        <AccountSection
                            title={t.account.title}
                            icon={UserRound}
                        >
                            <div className="grid gap-5 sm:grid-cols-2">
                                {(['firstName', 'lastName'] as const).map((field) => (
                                    <EditableNameField
                                        key={field}
                                        id={`settings-${field}`}
                                        label={t.account[field]}
                                        value={user[field]}
                                        editLabel={t.account.edit}
                                        saveLabel={t.account.save}
                                        cancelLabel={t.account.cancel}
                                        savingLabel={t.account.saving}
                                        errorLabel={t.account.nameRequired}
                                        invalidLabel={translations[lang].auth.invalidName}
                                        onSave={(value) => saveName(field, value)}
                                    />
                                ))}

                                <div>
                                    <p className="text-xs font-medium text-irent-muted">
                                        {t.account.email}
                                    </p>

                                    <p className="mt-1 break-all text-sm font-semibold text-irent-text">
                                        {user.email || notAvailable}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-irent-muted">
                                        {t.account.dateOfBirth}
                                    </p>

                                    <p className="mt-1 text-sm font-semibold text-irent-text">
                                        {user.dateOfBirth || notAvailable}
                                    </p>
                                </div>
                            </div>

                            <p className="text-xs leading-5 text-irent-muted">
                                {t.account.note}
                            </p>
                        </AccountSection>
                        <EmailChangeSettings
                            lang={lang}
                            currentEmail={user.email}
                            onEmailChanged={(email) => onUserUpdated({ email })}
                        />
                        <SecuritySettings lang={lang} />

                        <GoogleAccountSettings lang={lang} />

                        <NotificationSettings lang={lang} />

                        <ChatStorageSettings lang={lang} />
                    </div>
                </div>
            </div>
        </main>
    );
}