import { useState } from 'react';
import { Mail } from 'lucide-react';
import validator from 'validator';

import type { Language } from '../../types';
import { translations } from '../../translations';

import { AccountSection } from '../shared/AccountSection';
import { PasswordField } from '../auth/PasswordField';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { api } from '../../services/api';

interface Props {
    lang: Language;
    currentEmail: string;
    onEmailChanged: (email: string) => void;
}

type ErrorKey =
    | 'invalidEmail'
    | 'currentPasswordRequired'
    | 'currentPasswordError'
    | 'emailAlreadyUsed'
    | 'emailSameAsCurrent'
    | 'tooManyRequests'
    | 'invalidCode'
    | 'requestFailed';

type MessageKey = 'codeSent' | 'success';

export function EmailChangeSettings({
    lang,
    currentEmail,
    onEmailChanged,
}: Props) {
    const t = translations[lang].settings.emailChange;
    const authT = translations[lang].auth;
    const direction = lang === 'ar' ? 'rtl' : 'ltr';

    const [newEmail, setNewEmail] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [code, setCode] = useState('');
    const [codeSent, setCodeSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorKey, setErrorKey] = useState<ErrorKey | ''>('');
    const [messageKey, setMessageKey] = useState<MessageKey | ''>('');

    function errorKeyForStatus(
        status: number,
        badRequestKey: ErrorKey,
    ): ErrorKey {
        if (status === 400) return badRequestKey;
        if (status === 401) return 'currentPasswordError';
        if (status === 409) return 'emailAlreadyUsed';
        if (status === 429) return 'tooManyRequests';
        return 'requestFailed';
    }

    async function sendCode(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setErrorKey('');
        setMessageKey('');

        if (!newEmail.trim()) {
            setErrorKey('invalidEmail');
            return;
        }

        if (!validator.isEmail(newEmail.trim())) {
            setErrorKey('invalidEmail');
            return;
        }

        if (newEmail.trim().toLowerCase() === currentEmail.trim().toLowerCase()) {
            setErrorKey('emailSameAsCurrent');
            return;
        }

        if (!currentPassword) {
            setErrorKey('currentPasswordRequired');
            return;
        }

        setLoading(true);
        const result = await api('/auth/email/change/start', 'POST', {
            email: newEmail,
            currentPassword,
        });
        setLoading(false);

        if (!result.ok) {
            setErrorKey(errorKeyForStatus(result.status, 'emailSameAsCurrent'));
            return;
        }

        setCodeSent(true);
        setCode('');
        setMessageKey('codeSent');
    }

    async function verifyEmail(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setErrorKey('');
        setMessageKey('');

        if (code.length !== 8) {
            setErrorKey('invalidCode');
            return;
        }

        setLoading(true);
        const result = await api<{ email: string }>('/auth/email/change/verify', 'POST', { code });
        setLoading(false);

        if (!result.ok) {
            setErrorKey(errorKeyForStatus(result.status, 'invalidCode'));
            return;
        }

        onEmailChanged(result.data.email);
        setNewEmail('');
        setCurrentPassword('');
        setCode('');
        setCodeSent(false);
        setMessageKey('success');
    }

    function cancelChange() {
        setNewEmail('');
        setCurrentPassword('');
        setCode('');
        setCodeSent(false);
        setErrorKey('');
        setMessageKey('');
    }

    return (
        <AccountSection title={t.title} icon={Mail}>
            <div className="max-w-2xl space-y-5" dir={direction}>
                <p className="text-sm leading-6 text-irent-muted">
                    {t.description}
                </p>

                <div className="rounded-xl border border-irent-border bg-irent-background p-4">
                    <p className="text-xs text-irent-muted">{t.currentEmail}</p>
                    <p className="mt-1 break-all text-sm font-semibold text-irent-primary" dir="ltr">
                        {currentEmail}
                    </p>
                </div>

                {!codeSent ? (
                    <form onSubmit={sendCode} className="space-y-3">
                        <Label htmlFor="newEmail">{t.newEmail}</Label>
                        <Input
                            id="newEmail"
                            type="text"
                            inputMode="email"
                            dir={direction}
                            autoComplete="email"
                            value={newEmail}
                            onChange={(event) => setNewEmail(event.target.value)}
                            required
                        />

                        <PasswordField
                            id="emailChangeCurrentPassword"
                            label={t.currentPassword}
                            value={currentPassword}
                            onChange={setCurrentPassword}
                            autoComplete="current-password"
                            showPasswordText={authT.showPassword}
                            hidePasswordText={authT.hidePassword}
                            textDirection={direction}
                        />

                        <button
                            type="submit"
                            disabled={loading || !newEmail || !currentPassword}
                            className="rounded-xl bg-irent-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            {loading ? t.sending : t.sendCode}
                        </button>
                    </form>
                ) : (
                    <form onSubmit={verifyEmail} className="space-y-3">
                        <p className="text-sm text-irent-muted">{t.codeSent}</p>
                        <Label htmlFor="emailChangeCode">{t.verificationCode}</Label>
                        <Input
                            id="emailChangeCode"
                            value={code}
                            onChange={(event) => setCode(event.target.value)}
                            dir="ltr"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={8}
                            required
                        />

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="submit"
                                disabled={loading || code.length !== 8}
                                className="rounded-xl bg-irent-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                            >
                                {loading ? t.verifying : t.verifyAndSave}
                            </button>
                            <button
                                type="button"
                                onClick={cancelChange}
                                disabled={loading}
                                className="rounded-xl border border-irent-border px-5 py-2.5 text-sm font-semibold text-irent-muted"
                            >
                                {t.cancel}
                            </button>
                        </div>
                    </form>
                )}

                {errorKey && (
                    <p role="alert" className="text-sm text-red-600">
                        {t[errorKey]}
                    </p>
                )}

                {messageKey && (
                    <p role="status" className="text-sm text-green-700">
                        {t[messageKey]}
                    </p>
                )}
            </div>
        </AccountSection>
    );
}
