import { useEffect, useState, type FormEvent } from "react";
import type { Language } from "@/types";
import { translations } from "@/translations";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { PasswordField } from "@/Components/auth/PasswordField";
import { PasswordStrength } from "@/Components/auth/PasswordStrength";
import validator from 'validator';
import { isPasswordValid } from "@/utils/password";

import { api } from "@/services/api";

interface ForgotPasswordModalProps {
    lang: Language;
    onClose: () => void;
}

type PasswordResetStep = "email" | "verify" | "reset" | "success";

export function ForgotPasswordModal({ lang, onClose }: ForgotPasswordModalProps) {
    const t = translations[lang].auth;

    const [step, setStep] = useState<PasswordResetStep>("email");
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [grantToken, setGrantToken] = useState("");
    // Seconds left before a new code can be requested. The backend gives the number.
    const [resendSeconds, setResendSeconds] = useState(0);

    useEffect(() => {
        if (resendSeconds <= 0) return;

        const timeout = setTimeout(() => {
            setResendSeconds(resendSeconds - 1);

            // The wait is over: the "please wait" message goes away with it.
            if (resendSeconds === 1) {
                setError((current) => (current === t.tooManyRequests ? "" : current));
            }
        }, 1000);
        return () => clearTimeout(timeout);
    }, [resendSeconds, t.tooManyRequests]);

    useEffect(() => {
        if (step !== "verify") return;

        if (countdown <= 0) {
            // The code is too old: back to the email step, with the reason.
            setStep("email");
            setCode("");
            setError(t.codeExpired);
            return;
        }

        const timeout = setTimeout(() => setCountdown((value) => value - 1), 1000);
        return () => clearTimeout(timeout);
    }, [step, countdown, t.codeExpired]);

    const getTranslatedError = (backendMessage: string): string => {
        const errorMap: Record<string, string> = {
            'Please wait before requesting another code': t.tooManyRequests,
            'Email not found in our system': t.emailNotFound,
            'Invalid verification code': t.verificationFailed,
            'Verification code has expired': t.codeExpired,
            'No password reset request was found': t.codeExpired,
            'Too many incorrect attempts. Please request a new code.': t.tooManyAttempts,
            'Failed to send reset code': t.failedToSend,
            'Could not send password reset email': t.failedToSend,
            'This reset link has already been used': t.codeExpired,
            'Password reset has expired': t.codeExpired,
            'Invalid or expired reset grant': t.codeExpired,
            'You must verify the code first': t.codeExpired,
        };

        // Anything unknown gets the generic translated text, never the server sentence.
        return errorMap[backendMessage] ?? translations[lang].settings.security.requestFailed;
    };

    // Shows why a step failed. A wrong code can be tried again. A dead code (too
    // many wrong tries, or too old) can never work, so the user goes back to the
    // email step: the only thing left to do is to ask for a new code.
    const showError = (backendMessage: string) => {
        const message = getTranslatedError(backendMessage);
        setError(message);

        if (message === t.tooManyAttempts || message === t.codeExpired) {
            setStep("email");
            setCode("");
            setGrantToken("");
        }
    };

    const handleRequestReset = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        if (!email.trim()) {
            setError(t.missingFields);
            return;
        }

        if (!validator.isEmail(email.trim())) {
            setError(t.invalidEmail);
            return;
        }

        setIsSubmitting(true);

        const result = await api<{ retryAfterSeconds?: number }>("/auth/password/reset/request", "POST", {
            email: email.trim().toLowerCase(),
        });
        setIsSubmitting(false);

        // The wait before the next code: sent with a new code, and with "please wait".
        setResendSeconds(result.data.retryAfterSeconds ?? 0);

        if (!result.ok) {
            setError(getTranslatedError(result.message || "Failed to send reset code"));
            return;
        }

        setGrantToken("");
        setCountdown(300);
        setStep("verify");
    };

    const handleVerifyCode = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        if (!code.trim()) {
            setError(t.missingFields);
            return;
        }

        setIsSubmitting(true);

        const result = await api<{ grantToken?: string }>("/auth/password/reset/verify", "POST", {
            email: email.trim().toLowerCase(),
            code: code.trim(),
        });
        setIsSubmitting(false);

        if (!result.ok) {
            showError(result.message || "Invalid verification code");
            return;
        }

        if (typeof result.data.grantToken !== "string" || !result.data.grantToken) {
            setError(getTranslatedError("Verification failed"));
            return;
        }

        setGrantToken(result.data.grantToken);
        setStep("reset");
    };

    const handleResetPassword = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        setError("");

        if (!newPassword || !confirmPassword) {
            setError(t.missingFields);
            return;
        }

        if (!isPasswordValid(newPassword)) {
            setError(t.passwordRequirements);
            return;
        }

        if (newPassword !== confirmPassword) {
            setError(t.passwordMismatch);
            return;
        }

        setIsSubmitting(true);

        const result = await api("/auth/password/reset", "POST", {
            email: email.trim().toLowerCase(),
            grantToken,
            newPassword,
        });
        setIsSubmitting(false);

        if (!result.ok) {
            showError(result.message || "Failed to reset password");
            return;
        }

        setStep("success");
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, "0")}`;
    };

    return (
        <Dialog open title={t.resetPassword} closeLabel={t.close} onClose={onClose}>
                    <p className="mb-4 text-sm text-irent-muted">
                        {step === "email"
                            ? t.enterEmailForReset
                            : step === "verify"
                            ? t.enterVerificationCode
                            : step === "reset"
                            ? t.enterNewPassword
                            : t.passwordResetSuccess}
                    </p>

                    {error && (
                        <Alert variant="danger" className="mb-4">
                            {error}
                        </Alert>
                    )}

                    {step === "email" && (
                        <form onSubmit={handleRequestReset} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="reset-email">
                                    {t.contact}
                                </Label>
                                <Input
                                    id="reset-email"
                                    type="text"
                                    inputMode="email"
                                    
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        // The wait belongs to the email it was started for.
                                        setResendSeconds(0);
                                    }}
                                    autoComplete="email"
                                    required
                                />
                            </div>

                            {resendSeconds > 0 && (
                                <p className="text-xs text-muted-foreground text-center">
                                    {t.resendIn} {resendSeconds} {t.seconds}
                                </p>
                            )}

                            <div className="grid grid-cols-2 gap-2 pt-2">
                                <Button
                                    type="submit"
                                    disabled={isSubmitting || resendSeconds > 0}
                                >
                                    {isSubmitting
                                        ? t.sending
                                        : t.sendResetCode}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={onClose}
                                >
                                    {t.cancel}
                                </Button>
                            </div>
                        </form>
                    )}

                    {step === "verify" && (
                        <form onSubmit={handleVerifyCode} className="space-y-4">
                            <p className="text-sm text-muted-foreground">
                                {t.verificationCodeSent} {email}
                            </p>

                            <div className="space-y-2">
                                <Label htmlFor="verification-code">
                                    {t.verificationCode}
                                </Label>
                                <Input
                                    id="verification-code"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    maxLength={6}
                                    dir="ltr"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    required
                                    placeholder="000000"
                                />
                            </div>

                            <p className="text-xs text-muted-foreground text-center">
                                {t.codeExpires}: {formatTime(countdown)}
                            </p>

                            <div className="grid grid-cols-2 gap-2 pt-2">
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting
                                        ? t.verifyingCode
                                        : t.verifyCode}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setStep("email");
                                        setCode("");
                                    }}
                                >
                                    {t.back}
                                </Button>
                            </div>
                        </form>
                    )}

                    {step === "reset" && (
                        <form onSubmit={handleResetPassword} className="space-y-4">
                            <PasswordField
                                id="new-password"
                                label={t.newPassword}
                                value={newPassword}
                                onChange={setNewPassword}
                                autoComplete="new-password"
                                showPasswordText={t.showPassword}
                                hidePasswordText={t.hidePassword}
                            />

                            <PasswordStrength
                                password={newPassword}
                                labels={t.passwordStrength}
                            />

                            <PasswordField
                                id="confirm-password"
                                label={t.confirmPassword}
                                value={confirmPassword}
                                onChange={setConfirmPassword}
                                autoComplete="new-password"
                                showPasswordText={t.showPassword}
                                hidePasswordText={t.hidePassword}
                            />

                            <div className="grid grid-cols-2 gap-2 pt-2">
                                <Button
                                    type="submit"
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting
                                        ? t.resettingPassword
                                        : t.resetPassword}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setStep("email");
                                        setCode("");
                                        setGrantToken("");
                                        setNewPassword("");
                                        setConfirmPassword("");
                                    }}
                                >
                                    {t.back}
                                </Button>
                            </div>
                        </form>
                    )}

                    {step === "success" && (
                        <div className="space-y-4">
                            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                                <p className="text-sm text-green-800">
                                    ✓ {t.passwordResetSuccessMessage}
                                </p>
                            </div>
                            <Button
                                onClick={onClose}
                                className="w-full"
                            >
                                {t.close}
                            </Button>
                        </div>
                    )}
        </Dialog>
    );
}
