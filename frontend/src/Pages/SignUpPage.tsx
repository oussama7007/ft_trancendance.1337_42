

import { useEffect, useState, type FormEvent } from "react";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/Components/ui/card";
import { Button } from "@/Components/ui/button";
import { Input } from "@/Components/ui/input";
import { Label } from "@/Components/ui/label";
import { Select } from "@/Components/ui/select";
import { Alert } from "@/Components/ui/alert";

import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GoogleSignInButton } from "@/Components/auth/GoogleSignInButton";
import { PasswordField } from "@/Components/auth/PasswordField";
import { PasswordStrength } from "@/Components/auth/PasswordStrength";
import { DateOfBirthFields } from "@/Components/auth/DateOfBirthFields";
import { isPasswordValid } from "@/utils/password";
import { isLettersOnlyName } from "@/utils/name";
import validator from 'validator';

import type { Language } from '@/types';
import { translations } from '@/translations';

import { api } from "@/services/api";
const RESEND_COOLDOWN_SECONDS = 2 * 60;


type RegistrationUser = {
    id: number;
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    email: string;
    gender?: string;

};

// What the Google login route answers: the user, or a 2FA challenge to pass first.
type GoogleAnswer = {
    requiresTwoFactor?: boolean;
    challengeToken?: string;
    user?: RegistrationUser;
};

type SignUpErrorKey =
    | 'nameRequired'
    | 'invalidName'
    | 'nameTooLong'
    | 'invalidDateOfBirth'
    | 'ageRequirement'
    | 'registrationFailed'
    | 'invalidSession'
    | 'sessionMissing'
    | 'pleaseenteryouremail'
    | 'emailAlreadyRegistered'
    | 'invalidCode'
    | 'tooManyAttempts'
    | 'codeExpired'
    | 'emailVerificationRequired'
    | 'invalidEmail'
    | 'passwordRequirements'
    | 'passwordMismatch'
    | 'missingUser'
    | 'googleLoginFailed'
    | 'googleAccountNotLinked'
    | 'connectionError';


function getTodayDate(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Casablanca',
    }).format(new Date());
}

function isCalendarDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const birthDate = new Date(year, month - 1, day);

    return (
        birthDate.getFullYear() === year &&
        birthDate.getMonth() === month - 1 &&
        birthDate.getDate() === day
    );
}

function isOldEnough(value: string): boolean {
    const [year, month, day] = value.split('-').map(Number);
    const birthDate = new Date(year, month - 1, day);
    const today = new Date(getTodayDate() + 'T00:00:00');
    const minimumDate = new Date(today);
    minimumDate.setFullYear(today.getFullYear() - 18);

    return birthDate <= minimumDate;
}
interface SignUpPageProps {
    
    onRegistrationSuccess: (user: RegistrationUser) => void;
    lang: Language;
}


export function SignUpPage({ 
    onRegistrationSuccess, lang
 }: SignUpPageProps) {

    const t = translations[lang].auth;
    const navigate = useNavigate();
    const location = useLocation();


    const [currentStep, setCurrentStep] = useState(1);
    const [sessionId, setSessionId] = useState<string | null>(null)

    // The Google credential of a user who has no account yet. It comes from the
    // Google button on this page, or from the sign-in page. While it is set, the
    // email step is skipped: Google already verified the email.
    const [googleCredential, setGoogleCredential] = useState<string>(
        (location.state as { googleCredential?: string } | null)?.googleCredential ?? '',
    );


    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [birthDay, setBirthDay] = useState("");
    const [birthMonth, setBirthMonth] = useState("");
    const [birthYear, setBirthYear] = useState("");
    const [gender, setGender] = useState("");
    

    const [email, setEmail] = useState("");
    const [codeSent, setCodeSent] = useState(false);
    const [resendSeconds, setResendSeconds] = useState(0);
    const [verificationCode, setVerificationCode] = useState("");
    const [emailtVerified, setEmailVerified] = useState(false);

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorKey, setErrorKey] = useState<SignUpErrorKey | ''>('');
    const [isRateLimited, setIsRateLimited] = useState(false);
    const [codeSentSuccessfully, setCodeSentSuccessfully] = useState(false);



    useEffect(() => {
        if (resendSeconds <= 0) {
            return;
        }

        const timer = window.setInterval(() => {
            setResendSeconds((seconds) => Math.max(seconds - 1, 0));
        }, 1000);

        return () => window.clearInterval(timer);
    }, [resendSeconds]);

    function clearMessages() {
        setErrorKey('');
        setIsRateLimited(false);
        setCodeSentSuccessfully(false);
    }

    function goBack() {
        clearMessages();
        setCurrentStep(currentStep - 1);
    }

    // The Google button. A Google account that already has an iRent account
    // enters directly. A new one keeps its credential and fills the form.
    async function handleGoogle(credential: string) {
        clearMessages();
        setIsSubmitting(true);

        const result = await api<GoogleAnswer>('/auth/google/login', 'POST', { credential });
        setIsSubmitting(false);

        if (result.code === 'GOOGLE_ACCOUNT_NOT_REGISTERED') {
            setGoogleCredential(credential);
        } else if (result.code === 'GOOGLE_ACCOUNT_NOT_LINKED') {
            setErrorKey('googleAccountNotLinked');
        } else if (!result.ok) {
            setErrorKey(result.status === 0 ? 'connectionError' : 'googleLoginFailed');
        } else if (result.data.requiresTwoFactor) {
            // The account has 2FA on: the sign-in page asks for the code.
            navigate('/signin', { state: { challengeToken: result.data.challengeToken } });
        } else if (result.data.user) {
            onRegistrationSuccess(result.data.user);
        } else {
            setErrorKey('missingUser');
        }
    }



 

    async function handlePersonalInfo(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        clearMessages();

        const cleanFirstName = firstName.trim();
        const cleanLastName = lastName.trim();

        if (!cleanFirstName || !cleanLastName) {
            setErrorKey('nameRequired');
            return;
        }

        if (cleanFirstName.length > 20 || cleanLastName.length > 20) {
            setErrorKey('nameTooLong');
            return;
        }

        if (!isLettersOnlyName(cleanFirstName)) {
            setErrorKey('invalidName');
            return;
        }

        if (!isLettersOnlyName(cleanLastName)) {
            setErrorKey('invalidName');
            return;
        }

        const dateOfBirth = `${birthYear}-${birthMonth.padStart(2, '0')}-${birthDay.padStart(2, '0')}`;

        if (
            !birthDay ||
            !birthMonth ||
            !birthYear ||
            !isCalendarDate(dateOfBirth)
        ) {
            setErrorKey('invalidDateOfBirth');
            return;
        }

        if (!isOldEnough(dateOfBirth)) {
            setErrorKey('ageRequirement');
            return;
        }

        setIsSubmitting(true);

        const bodyData: Record<string, string> = {
            firstName: cleanFirstName,
            lastName: cleanLastName,
            dateOfBirth,
            gender,
        };

        // Sign up with Google: the backend reads the verified email from the credential.
        if (googleCredential) {
            bodyData.credential = googleCredential;
        }

        const result = await api<{ sessionId?: string }>("/auth/register/start", "POST", bodyData);
        setIsSubmitting(false);

        if (!result.ok) {
            if (result.status === 401) {
                // The Google credential is too old or not valid: the button comes back.
                setGoogleCredential('');
                setErrorKey('googleLoginFailed');
            } else if (result.status === 409) {
                setErrorKey('emailAlreadyRegistered');
            } else {
                setErrorKey(result.status === 0 ? 'connectionError' : 'registrationFailed');
            }
            return;
        }

        if (typeof result.data.sessionId !== "string" || !result.data.sessionId) {
            setErrorKey('invalidSession');
            return;
        }
        setSessionId(result.data.sessionId);

        // With Google the email is already verified, so the email step is skipped.
        if (googleCredential) {
            setEmailVerified(true);
            setCurrentStep(3);
        } else {
            setCurrentStep(2);
        }
    }

    async function handleSendCode(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        clearMessages();
        
        if (sessionId === null) {
            setErrorKey('sessionMissing');
            return;
        }

        if (resendSeconds > 0) {
            return;
        }

        if (!email.trim()) {
            setErrorKey('pleaseenteryouremail');
            return;
        }

        if (!validator.isEmail(email.trim())) {
            setErrorKey('invalidEmail');
            return;
        }

        setIsSubmitting(true);

        const result = await api("/auth/register/contact", "POST", {
            sessionId: sessionId,
            email: email.trim(),
        });
        setIsSubmitting(false);

        if (!result.ok) {
            if (result.status === 429) {
                setIsRateLimited(true);
            } else if (result.status === 409) {
                setErrorKey('emailAlreadyRegistered');
            } else {
                setErrorKey(result.status === 0 ? 'connectionError' : 'registrationFailed');
            }
            return;
        }

        setCodeSent(true);
        setVerificationCode("");
        setResendSeconds(RESEND_COOLDOWN_SECONDS);
        setCodeSentSuccessfully(true);
    }



    async function handleVerification(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        clearMessages();
        if (sessionId === null) {
            setErrorKey('sessionMissing');
            return;
        }
        setIsSubmitting(true);

        const result = await api("/auth/register/verify", "POST", {
            sessionId: sessionId,
            code: verificationCode,
        });
        setIsSubmitting(false);

        if (result.status === 0) {
            setErrorKey('connectionError');
            return;
        }

        if (!result.ok) {
            const tooManyAttempts =
                result.message.startsWith('Too many incorrect attempts') ||
                result.message.startsWith('Request a verification code first');
            const expired = result.message === 'Verification code has expired';

            setErrorKey(tooManyAttempts ? 'tooManyAttempts' : expired ? 'codeExpired' : 'invalidCode');

            // A wrong code can be tried again. A dead code can never work, so its
            // field is hidden: the only thing left to do is to ask for a new code.
            if (tooManyAttempts || expired) {
                setCodeSent(false);
                setVerificationCode("");
            }
            return;
        }

        setEmailVerified(true);
        setCurrentStep(3);
    }


    async function handlePassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        clearMessages();

        if (sessionId === null) {
            setErrorKey('sessionMissing');
            return;
        }
        if (!emailtVerified) {
            setErrorKey('emailVerificationRequired');
            setCurrentStep(2);
            return;
        }

        if (!isPasswordValid(password)) {
            setErrorKey('passwordRequirements');
            return;
        }

        if (password !== confirmPassword) {
            setErrorKey('passwordMismatch');
            return;
        }

        setIsSubmitting(true);

        const result = await api<{ user?: RegistrationUser }>("/auth/register/finish", "POST", {
            sessionId: sessionId,
            password: password,
        });
        setIsSubmitting(false);

        if (!result.ok) {
            setErrorKey(result.status === 0 ? 'connectionError' : 'registrationFailed');
            return;
        }

        if (!result.data.user) {
            setErrorKey('missingUser');
            return;
        }

        onRegistrationSuccess(result.data.user);
    }



    // The title and description of each of the three steps.
    const { title, description } = [
        { title: t.createAccountTitle, description: t.personalInfoDescription },
        { title: t.verifyContactTitle, description: t.verifyContactDescription },
        { title: t.createPasswordTitle, description: t.createPasswordDescription },
    ][currentStep - 1];



    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
            <Card className="w-full max-w-lg">

                <CardHeader className="space-y-3">
                            <p className="text-sm text-muted-foreground">
                                {t.step} {currentStep} {t.of} 3
                            </p>

                            <div className="flex gap-2">
                                {[1, 2, 3].map((step) => (
                                    <div
                                        key={step}
                                        className={"h-1.5 flex-1 rounded-full " + (step <= currentStep ? "bg-primary" : "bg-muted")}
                                    />
                                ))}
                            </div>
                        
                    

                    <CardTitle className="text-2xl">{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                </CardHeader>

                <CardContent>
               
                    {errorKey && (
                        <p
                            role="alert"
                            className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-700"
                        >
                            {t[errorKey as keyof typeof t] as string}
                            {errorKey === 'googleAccountNotLinked' && (
                                <>
                                    {' '}
                                    <Link to="/signin" className="font-semibold underline">
                                        {t.signIn}
                                    </Link>
                                </>
                            )}
                        </p>
                    )}

                    {isRateLimited && (
                        <p
                            role="alert"
                            className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-700"
                        >
                            {t.tooManyCodeRequests}
                        </p>
                    )}

                    {codeSentSuccessfully && (
                        <p className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-700">
                            {t.codeSent}
                        </p>
                    )}

                



                  
                    {currentStep === 1 && googleCredential && (
                        <Alert className="mb-4">{t.googleSignupNotice}</Alert>
                    )}

                    {currentStep === 1 && (
                        <form onSubmit={handlePersonalInfo}  className="space-y-4">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="firstName">{t.firstName}</Label>
                                    <Input
                                        id="firstName"
                                        maxLength={20}
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="lastName">{t.lastName}</Label>
                                    <Input
                                        id="lastName"
                                        maxLength={20}
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <DateOfBirthFields
                                day={birthDay}
                                month={birthMonth}
                                year={birthYear}
                                onDayChange={setBirthDay}
                                onMonthChange={setBirthMonth}
                                onYearChange={setBirthYear}
                                t={t}
                                currentYear={Number(getTodayDate().slice(0, 4))}
                            />

                            <div className="space-y-2">
                                <Label htmlFor="gender">{t.gender}</Label>
                                <Select
                                    id="gender"
                                    value={gender}
                                    onChange={(e) => setGender(e.target.value)}
                                    required
                                >
                                    <option value="" disabled>
                                        {t.selectGender}
                                    </option>
                                    <option value="male">{t.male}</option>
                                    <option value="female">{t.female}</option>
                                </Select>
                            </div>


                            <Button type="submit" className="w-full" disabled={isSubmitting}>
                                {isSubmitting ? t.loading : t.continue}
                            </Button>
                        </form>
                    )}

                    {currentStep === 1 && !googleCredential && import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                        <>
                            <div className="my-5 flex items-center gap-3">
                                <div className="h-px flex-1 bg-gray-200" />
                                <span className="text-xs text-gray-500">{t.or}</span>
                                <div className="h-px flex-1 bg-gray-200" />
                            </div>

                            <GoogleSignInButton
                                lang={lang}
                                text="signup_with"
                                disabled={isSubmitting}
                                onCredential={(credential) => {
                                    void handleGoogle(credential);
                                }}
                            />
                        </>
                    )}

                
                    {currentStep === 2 && (
                        <div className="space-y-6">

                   
                            <form onSubmit={handleSendCode} className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="contact">{t.signInDescription}</Label>
                                    <Input
                                        id="contact"
                                        type="text"
                                        inputMode="email"
                                        
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required 
                                    />
                                </div>

                                <Button
                                    type="submit"
                                    className="w-full"
                                    disabled={isSubmitting || resendSeconds > 0}
                                >
                                    {isSubmitting
                                        ? t.sending
                                        : resendSeconds > 0
                                            ? `${t.resendIn} ${resendSeconds} ${t.seconds}`
                                            : t.sendCode}
                                </Button>
                            </form>

                       
                            {codeSent && (
                                <form onSubmit={handleVerification} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="verificationCode">{t.verificationCode}</Label>
                                        <Input
                                            id="verificationCode"
                                            type="text"
                                            placeholder="123456"
                                            maxLength={6}
                                            value={verificationCode}
                                            onChange={(e) => setVerificationCode(e.target.value)}
                                            required 
                                        />
                                    </div>

                                    <Button type="submit" className="w-full" disabled={isSubmitting}>
                                        {isSubmitting ? t.verifying : t.verifyAndContinue}
                                    </Button>
                                </form>
                            )}

                            <Button
                                type="button"
                                variant="outline"
                                onClick={goBack}
                                className="w-full"
                            >
                                {t.back}
                            </Button>
                        </div>
                    )}

                
                    {currentStep === 3 && (
                        <form onSubmit={handlePassword} className="space-y-4 text-start">

                            <PasswordField
                                    id="password"
                                    label={t.password}
                                    value={password}
                                    onChange={setPassword}
                                    showPasswordText={t.showPassword}
                                    hidePasswordText={t.hidePassword}
                                />
                            
                            <PasswordStrength
                                password={password}
                                labels={t.passwordStrength}
                            />

                            <PasswordField
                                    id="confirmPassword"
                                    value={confirmPassword}
                                    label={t.confirmPassword}
                                    onChange={setConfirmPassword}
                                    showPasswordText={t.showPassword}
                                    hidePasswordText={t.hidePassword}
                                />
                                {confirmPassword && password !== confirmPassword && (
                                        <p className="text-sm text-red-600">
                                            {t.passwordMismatch}
                                        </p>
                                )}
                            <Button type="submit" className="w-full" disabled={isSubmitting}>
                                {isSubmitting ? t.creatingAccount : t.completeSignup}
                            </Button>

                        </form>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}



