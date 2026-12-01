import { useEffect, useState } from 'react';
import { GoogleSignInButton } from '../auth/GoogleSignInButton';
import { PasswordField } from '../auth/PasswordField';
import { AccountSection } from '../shared/AccountSection';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link2 } from 'lucide-react';
import type { Language } from '../../types';
import { translations } from '../../translations';

import { api, type ApiResult } from '../../services/api';

interface Props {
    lang: Language;
}

interface SecurityData {
    googleEmail: string | null;
    totp2faEnabled: boolean;
}

export function GoogleAccountSettings({ lang }: Props) {
    const t = translations[lang].settings.security;
    const authT = translations[lang].auth;
    const [googleEmail, setGoogleEmail] =
        useState<string | null>(null);
    const [totpEnabled, setTotpEnabled] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [code, setCode] = useState('');

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);

    // Picks the translated text for a failed request.
    function errorText(result: ApiResult<unknown>): string {
        if (result.status === 503) return t.googleNotConfigured;
        if (result.status === 409) return t.googleAlreadyLinked;
        if (result.message === 'Current password is incorrect') return t.currentPasswordError;
        if (result.message === 'Invalid verification code') return authT.invalidCode;
        if (result.status === 401) return t.googleAuthFailed;

        return t.requestFailed;
    }

    async function loadSecurity() {
        const result = await api<SecurityData>('/auth/security');

        if (!result.ok) {
            setError(errorText(result));
            return;
        }

        setGoogleEmail(result.data.googleEmail);
        setTotpEnabled(result.data.totp2faEnabled);
    }

    useEffect(() => {
        void loadSecurity();
    }, []);

    async function linkGoogle(credential: string) {
        setError('');
        setMessage('');
        setLoading(true);

        const result = await api('/auth/google/link', 'POST', {
            credential,
            currentPassword,
            code: code || undefined,
        });

        if (result.ok) {
            setCurrentPassword('');
            setCode('');
            await loadSecurity();
            setMessage(t.googleConnectSuccess);
        } else {
            setError(errorText(result));
        }

        setLoading(false);
    }

    return (
       <AccountSection
            title={t.googleTitle}
            icon={Link2}
        >
            <div className="max-w-2xl space-y-4">
                {googleEmail ? (
                    <>
                       <div className="rounded-xl border border-irent-border bg-irent-background p-4">
                            <p className="text-xs text-irent-muted">
                                {t.googleConnected}
                            </p>

                            <p className="mt-1 break-all text-sm font-semibold text-irent-primary">
                                {googleEmail}
                            </p>
                        </div>
                    </>
                ) : (
                    <>
                        <p className="text-sm text-irent-muted">
                            {t.googleDescription}
                         </p>

                            {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
                                loading ? (
                                    <p role="status" className="text-sm text-irent-muted">
                                        {t.sending}
                                    </p>
                                ) : (
                                    <div className="max-w-sm space-y-3">
                                        <PasswordField
                                            id="googleLinkPassword"
                                            label={t.currentPassword}
                                            value={currentPassword}
                                            onChange={setCurrentPassword}
                                            autoComplete="current-password"
                                            showPasswordText={authT.showPassword}
                                            hidePasswordText={authT.hidePassword}
                                            textDirection={lang === 'ar' ? 'rtl' : 'ltr'}
                                        />

                                        {totpEnabled && (
                                            <div className="space-y-2">
                                                <Label htmlFor="googleLinkCode">
                                                    {t.totpCode}
                                                </Label>
                                                <Input
                                                    id="googleLinkCode"
                                                    value={code}
                                                    onChange={(event) => setCode(event.target.value)}
                                                    dir="ltr"
                                                    autoComplete="one-time-code"
                                                    maxLength={64}
                                                />
                                            </div>
                                        )}

                                        <GoogleSignInButton
                                            lang={lang}
                                            text="continue_with"
                                            disabled={!currentPassword || (totpEnabled && !code)}
                                            onCredential={(credential) => {
                                                void linkGoogle(credential);
                                            }}
                                        />
                                    </div>
                                )
                            ) : (
                                <p className="text-sm text-amber-600">
                                    {t.googleNotConfigured}
                                </p>
                            )}
                    </>
                )}

                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}

                {message && (
                    <p role="status" className="text-sm text-green-700">
                        {message}
                    </p>
                )}
            </div>
        </AccountSection>
    );
}