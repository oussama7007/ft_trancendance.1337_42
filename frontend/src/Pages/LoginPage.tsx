
import { useState, type FormEvent } from "react";
import { GoogleSignInButton } from "@/Components/auth/GoogleSignInButton";
import validator from "validator";
import type { Language } from "@/types";
import { translations } from "@/translations";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

import { Link } from 'react-router-dom';
import { PasswordField } from "@/Components/auth/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { ForgotPasswordModal } from "@/Components/auth/ForgotPasswordModal";

import { api } from "@/services/api";

type LoginUser = {
    id: number;
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    email: string;
    avatarUrl?: string | null;
};

// What the three login routes answer: the user, or a 2FA challenge to pass first.
type LoginAnswer = {
    requiresTwoFactor?: boolean;
    challengeToken?: string;
    user?: LoginUser;
};

interface LoginPageProps {
    lang: Language;
    onLoginSuccess: (user: LoginUser) => void;
}

export function LoginPage({ lang ,onLoginSuccess }: LoginPageProps) {

    const t = translations[lang].auth;

    const [challengeToken, setChallengeToken] = useState('');
    const [totpCode, setTotpCode] = useState('');
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [loginErrorKey, setLoginErrorKey] = useState<
        | 'invalidCredentials'
        | 'connectionError'
        | 'googleNotRegistered'
        | 'googleNotLinked'
        | ''
    >('');
    const [showForgotPassword, setShowForgotPassword] = useState(false);



    async function handleGoogleLogin(credential: string) {
        setError('');
        setLoginErrorKey('');
        setIsSubmitting(true);

        const result = await api<LoginAnswer>('/auth/google/login', 'POST', { credential });
        setIsSubmitting(false);

        if (!result.ok) {
            if (result.code === 'GOOGLE_ACCOUNT_NOT_REGISTERED') {
                setLoginErrorKey('googleNotRegistered');
            } else if (result.code === 'GOOGLE_ACCOUNT_NOT_LINKED') {
                setLoginErrorKey('googleNotLinked');
            } else if (result.status >= 500) {
                setError(`${t.googleLoginFailed} (${result.status})`);
            } else {
                setError(t.googleLoginFailed);
            }
            return;
        }

        finishLogin(result.data);
    }

    // After the password or Google step: ask for the 2FA code, or enter the app.
    function finishLogin(answer: LoginAnswer) {
        if (answer.requiresTwoFactor) {
            setChallengeToken(answer.challengeToken ?? '');
            setPassword('');
            return;
        }

        if (!answer.user) {
            setError(t.missingUser);
            return;
        }

        onLoginSuccess(answer.user);
    }

    // Leaves the code screen and shows the reason above the email and password form.
    function restartLogin(message: string) {
        setChallengeToken('');
        setTotpCode('');
        setError(message);
    }

    async function handleTotpVerify(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();
        setError('');
        setIsSubmitting(true);

        const result = await api<LoginAnswer>('/auth/2fa/totp/login/verify', 'POST', {
            challengeToken,
            code: totpCode,
        });
        setIsSubmitting(false);

        if (!result.ok) {
            // A wrong code can be tried again. In the two cases after it, the sign-in
            // attempt is over, so the user goes back to the email and password form.
            if (result.message === 'Invalid verification code') {
                setError(t.invalidCode);
            } else if (result.message.startsWith('Too many incorrect attempts')) {
                restartLogin(t.loginTooManyCodes);
            } else if (result.message.startsWith('Login challenge')) {
                restartLogin(t.loginAttemptExpired);
            } else {
                setError(t.verificationFailed);
            }
            return;
        }

        if (!result.data.user) {
            setError(t.missingUser);
            return;
        }

        onLoginSuccess(result.data.user);
    }


    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setLoginErrorKey('');

        const cleanEmail = email.trim();

        if (!cleanEmail || !password) {
            setError(t.missingFields);
            return;
        }

        if (!validator.isEmail(cleanEmail)) {
            setError(t.invalidEmail);
            return;
        }

        setIsSubmitting(true);

        const result = await api<LoginAnswer>('/auth/login', 'POST', {
            email: cleanEmail.toLowerCase(),
            password,
        });
        setIsSubmitting(false);

        if (!result.ok) {
            // No answer or a server error is a connection problem.
            // Any other failure means a wrong email or password.
            setLoginErrorKey(
                result.status === 0 || result.status >= 500
                    ? 'connectionError'
                    : 'invalidCredentials',
            );
            return;
        }

        finishLogin(result.data);
    }


return (
    <main
        className="flex min-h-screen items-center justify-center bg-irent-background px-4 py-10"
    >
        <Card className="w-full max-w-md">
            <CardHeader className="space-y-2">
                <CardTitle className="text-2xl">
                    {t.signInTitle}
                </CardTitle>

                <CardDescription>
                    {t.signInDescription}
                </CardDescription>
            </CardHeader>

            <CardContent>
                            {(error || loginErrorKey) && (
                                <Alert variant="danger" className="mb-4">
                                    {loginErrorKey === 'invalidCredentials'
                                        ? t.invalidCredentials
                                        : loginErrorKey === 'connectionError'
                                            ? t.connectionError
                                            : loginErrorKey === 'googleNotRegistered'
                                                ? (
                                                    <>
                                                        {t.googleAccountNotRegistered}{' '}
                                                        <Link
                                                            to="/signup"
                                                            className="font-semibold underline"
                                                        >
                                                            {t.createAccount}
                                                        </Link>
                                                    </>
                                                )
                                                : loginErrorKey === 'googleNotLinked'
                                                    ? t.googleAccountNotLinked
                                                    : error}
                                </Alert>
                            )}

                {challengeToken ? (
                <form
                    onSubmit={handleTotpVerify}
                    className="space-y-4"
                >
                    <p className="text-sm text-muted-foreground">
                        {t.totpLoginDescription}
                    </p>

                    <Label htmlFor="totpCode">
                        {t.totpCode}
                    </Label>

                    <Input
                        id="totpCode"
                        value={totpCode}
                        onChange={(event) => setTotpCode(event.target.value)}
                        maxLength={64}
                        dir="ltr"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        autoComplete="one-time-code"
                        required
                    />

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? t.verifyingCode : t.verifyAndSignIn}
                    </Button>
                </form>
                ) : (
                <>

                     <form
                            onSubmit={handleLogin}
                            className="space-y-4"
                        >
                            <div className="space-y-2">
                                <Label htmlFor="email">
                                    {t.contact}
                                </Label>

                                <Input
                                    id="email"
                                    type="text"
                                    inputMode="email"
                                    
                                    value={email}
                                    onChange={(event) =>
                                        setEmail(event.target.value)
                                    }
                                    autoComplete="email"
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="password">
                                        {t.password}
                                    </Label>
                                    <button
                                        type="button"
                                        onClick={() => setShowForgotPassword(true)}
                                        className="text-sm text-blue-600 hover:underline"
                                    >
                                        {t.forgotPassword}
                                    </button>
                                </div>
                                <PasswordField
                                    id="password"
                                    label=""
                                    value={password}
                                    onChange={setPassword}
                                    autoComplete="current-password"
                                    showPasswordText={t.showPassword}
                                    hidePasswordText={t.hidePassword}
                                />
                            </div>

                <Button
                    type="submit"
                    className="w-full"
                    disabled={isSubmitting}
                >
                    {isSubmitting
                        ? t.signingIn
                        : t.signIn}
                </Button>
            </form>

            {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                <>
                    <div className="my-5 flex items-center gap-3">
                        <div className="h-px flex-1 bg-gray-200" />

                        <span className="text-xs text-gray-500">
                            {t.or}
                        </span>

                        <div className="h-px flex-1 bg-gray-200" />
                    </div>

                    <div className="space-y-3">
                        <GoogleSignInButton
                            lang={lang}
                            disabled={isSubmitting}
                            onCredential={(credential) => {
                                void handleGoogleLogin(credential);
                            }}
                        />
                    </div>
                </>
            )}
        </>
    )}            </CardContent>
        </Card>

        {showForgotPassword && (
            <ForgotPasswordModal
                lang={lang}
                onClose={() => setShowForgotPassword(false)}
            />
        )}
    </main>
);

}
