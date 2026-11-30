import { useEffect, useState } from 'react';
import { GoogleSignInButton } from '../auth/GoogleSignInButton';
import { PasswordField } from '../auth/PasswordField';
import { AccountSection } from '../shared/AccountSection';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link2 } from 'lucide-react';
import type { Language } from '../../types';
import { translations } from '../../translations';

import { API_URL } from '../../config';



interface Props {
    lang: Language;
}


interface SecurityData {
    googleEmail: string | null;
    totp2faEnabled: boolean;
}

async function request<T>(
    path: string,
    method = 'GET',
    body?: object,
): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
        method,
        credentials: 'include',
        headers: body
            ? { 'Content-Type': 'application/json' }
            : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data?.ok === false) {
        const status = response.ok ? Number(data.status) : response.status;
        const message = status === 503
            ? 'googleNotConfigured'
            : status === 409
                ? 'googleAlreadyLinked'
                : data?.message === 'Current password is incorrect'
                    ? 'currentPasswordError'
                    : data?.message === 'Invalid verification code'
                        ? 'invalidCode'
                        : status === 401
                            ? 'googleAuthFailed'
                            : 'requestFailed';

        throw new Error(message);
    }

    return data as T;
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

    function getErrorMessage(error: unknown): string {
        if (error instanceof Error) {
            if (error.message === 'googleNotConfigured') {
                return t.googleNotConfigured;
            }

            if (error.message === 'googleAuthFailed') {
                return t.googleAuthFailed;
            }

            if (error.message === 'googleAlreadyLinked') {
                return t.googleAlreadyLinked;
            }

            if (error.message === 'currentPasswordError') {
                return t.currentPasswordError;
            }

            if (error.message === 'invalidCode') {
                return authT.invalidCode;
            }
        }

        return t.requestFailed;
    }

    async function loadSecurity() {
        const data = await request<SecurityData>(
            '/auth/security',
        );

        setGoogleEmail(data.googleEmail);
        setTotpEnabled(data.totp2faEnabled);
    }

    useEffect(() => {
        loadSecurity().catch((error: Error) => {
            setError(getErrorMessage(error));
        });
    }, []);

    async function linkGoogle(credential: string) {
        setError('');
        setMessage('');

        try {
            setLoading(true);

            await request(
                '/auth/google/link',
                'POST',
                {
                    credential,
                    currentPassword,
                    code: code || undefined,
                },
            );

            setCurrentPassword('');
            setCode('');
            await loadSecurity();

            setMessage(t.googleConnectSuccess);
        } catch (error) {
            setError(getErrorMessage(error));
        } finally {
            setLoading(false);
        }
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