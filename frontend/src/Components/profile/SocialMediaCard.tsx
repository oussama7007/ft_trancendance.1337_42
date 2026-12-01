import { useState } from 'react';

import {
    ExternalLink,
    Pencil,
    Save,
    Share2,
    X,
} from 'lucide-react';

import type { Language, User } from '../../types';
import type { ProfileTranslations } from '../../translations';

import { FaFacebook, FaInstagram, FaLinkedin } from 'react-icons/fa';

import { AccountSection } from '../shared/AccountSection';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// The three networks are described once. The form, the check and the list all loop over this.
const NETWORKS = [
    { name: 'linkedin', label: 'LinkedIn', icon: FaLinkedin, placeholder: 'https://linkedin.com/in/username' },
    { name: 'instagram', label: 'Instagram', icon: FaInstagram, placeholder: 'https://instagram.com/username' },
    { name: 'facebook', label: 'Facebook', icon: FaFacebook, placeholder: 'https://facebook.com/username' },
] as const;

type SocialLinks = Record<(typeof NETWORKS)[number]['name'], string | null>;

interface SocialMediaCardProps {
    user: User;
    lang: Language;
    t: ProfileTranslations['social'];
    onSave: (links: SocialLinks) => Promise<void>;
}

type SocialErrorKey = 'invalidLink' | 'saveError';
type SocialMessageKey = 'saveSuccess';

// Returns the clean link, or null when it is empty or does not belong to the site.
function getSafeSocialUrl(
    value: string,
    domain: string,
): string | null {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
        return null;
    }

    const candidate = /^https?:\/\//i.test(trimmedValue)
        ? trimmedValue
        : `https://${trimmedValue}`;

    try {
        const url = new URL(candidate);

        const validDomain =
            url.hostname === domain ||
            url.hostname.endsWith(`.${domain}`);

        if (
            (url.protocol !== 'https:' &&
                url.protocol !== 'http:') ||
            !validDomain
        ) {
            return null;
        }

        return url.toString();
    } catch {
        return null;
    }
}

function toDraft(user: User) {
    return {
        linkedin: user.linkedin ?? '',
        instagram: user.instagram ?? '',
        facebook: user.facebook ?? '',
    };
}

export function SocialMediaCard({
    user,
    lang,
    t,
    onSave,
}: SocialMediaCardProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [draft, setDraft] = useState(toDraft(user));
    const [loading, setLoading] = useState(false);
    const [errorKey, setErrorKey] = useState<SocialErrorKey | ''>('');
    const [messageKey, setMessageKey] = useState<SocialMessageKey | ''>('');
    const direction = lang === 'ar' ? 'rtl' : 'ltr';

    // The form always starts from the saved links.
    function startEditing() {
        setDraft(toDraft(user));
        setErrorKey('');
        setMessageKey('');
        setIsEditing(true);
    }

    function cancelEditing() {
        setErrorKey('');
        setIsEditing(false);
    }

    async function handleSave(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorKey('');
        setMessageKey('');

        const links: SocialLinks = { linkedin: null, instagram: null, facebook: null };

        for (const { name } of NETWORKS) {
            links[name] = getSafeSocialUrl(draft[name], `${name}.com`);

            if (draft[name].trim() && !links[name]) {
                setErrorKey('invalidLink');
                return;
            }
        }

        try {
            setLoading(true);
            await onSave(links);

            setIsEditing(false);
            setMessageKey('saveSuccess');
        } catch {
            setErrorKey('saveError');
        } finally {
            setLoading(false);
        }
    }

    // Only the saved links that are valid are shown.
    const links = NETWORKS.flatMap(({ name, icon }) => {
        const url = getSafeSocialUrl(user[name] ?? '', `${name}.com`);

        return url ? [{ name, icon, url }] : [];
    });

    return (
        <AccountSection
            title={t.title}
            icon={Share2}
            action={
                !isEditing ? (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-irent-accent"
                        onClick={startEditing}
                    >
                        <Pencil size={16} />
                        {t.edit}
                    </Button>
                ) : undefined
            }
        >
            {isEditing ? (
                <form
                    onSubmit={handleSave}
                    className="space-y-4"
                    dir={direction}
                >
                    {NETWORKS.map(({ name, label, icon: Icon, placeholder }) => (
                        <div key={name} className="space-y-2">
                            <Label htmlFor={name}>
                                <Icon aria-hidden="true" />
                                <span className="sr-only">{label}</span>
                            </Label>

                            <Input
                                id={name}
                                type="url"
                                dir={direction}
                                placeholder={placeholder}
                                value={draft[name]}
                                onChange={(event) =>
                                    setDraft({
                                        ...draft,
                                        [name]: event.target.value,
                                    })
                                }
                            />
                        </div>
                    ))}

                    {errorKey && (
                        <p role="alert" className="text-sm text-red-600">
                            {t[errorKey]}
                        </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={cancelEditing}
                        >
                            <X size={15} />
                            {t.cancel}
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={loading}
                        >
                            <Save size={15} />
                            {loading ? t.saving : t.save}
                        </Button>
                    </div>
                </form>
            ) : (
                <>
                    {links.length > 0 ? (
                        <div className="flex flex-col gap-2">
                            {links.map(({ name, icon: Icon, url }) => (
                                <a
                                    key={name}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group flex min-w-0 items-center gap-3 rounded-xl p-2 transition hover:bg-irent-background"
                                >
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-irent-accent-soft text-irent-accent">
                                        <Icon size={21} aria-hidden="true" />
                                    </span>

                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-semibold text-irent-primary">
                                            {name}
                                        </span>

                                        <span className="block truncate text-xs text-irent-muted">
                                            {url}
                                        </span>
                                    </span>

                                    <ExternalLink
                                        size={17}
                                        className="shrink-0 text-irent-muted group-hover:text-irent-accent"
                                    />
                                </a>
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-xl bg-irent-background px-4 py-5 text-sm leading-6 text-irent-muted">
                            {t.empty}
                        </p>
                    )}
                </>
            )}

            {messageKey && (
                <p role="status" className="mt-3 text-sm text-green-700">
                    {t[messageKey]}
                </p>
            )}
        </AccountSection>
    );
}
