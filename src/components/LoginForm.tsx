import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import {
  applyAuthPersistence,
  auth,
  GOOGLE_CLIENT_ID,
  googleProvider,
} from '../firebase';
import {
  portalRoleToProfileMode,
  type PortalRole,
} from '../services/portalRole';
import { saveUserPrivateProfile } from '../services/userProfileService';
import {
  loadGoogleIdentityServices,
  type GoogleCredentialResponse,
} from '../utils/googleIdentity';
import { mapFirebaseAuthError } from '../utils/userFriendlyError';
import {
  COUNTRY_CODES,
  isValidEmail,
  isValidPhoneForCode,
  normalizePhoneDigits,
  sanitizeText,
} from '../utils/validation';

export type AuthViewMode = 'login' | 'signup' | 'forgot' | 'verify-email';

interface LoginFormProps {
  mode: AuthViewMode;
  onModeChange: (nextMode: AuthViewMode) => void;
  portalRole?: PortalRole;
  unverifiedUser: User | null;
  onVerificationComplete: () => Promise<void>;
}

type NoticeState = {
  tone: 'error' | 'info' | 'success';
  message: string;
} | null;

export const LoginForm: React.FC<LoginFormProps> = ({
  mode,
  onModeChange,
  portalRole = 'user',
  unverifiedUser,
  onVerificationComplete,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [gisReady, setGisReady] = useState(false);
  const gisButtonRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  submittingRef.current = submitting;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const switchMode = (next: AuthViewMode) => {
    submittingRef.current = false;
    setSubmitting(false);
    setNotice(null);
    setPassword('');
    setShowPassword(false);
    onModeChange(next);
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || (mode !== 'login' && mode !== 'signup')) {
      setGisReady(false);
      return;
    }

    let cancelled = false;
    let gisApiRef: Awaited<ReturnType<typeof loadGoogleIdentityServices>> | null =
      null;

    const handleCredential = async (response: GoogleCredentialResponse) => {
      if (cancelled || submittingRef.current) return;
      if (!response?.credential) {
        setNotice({
          tone: 'error',
          message: 'Google sign-in did not return an ID token. Try again.',
        });
        return;
      }

      submittingRef.current = true;
      setNotice(null);
      setSubmitting(true);
      try {
        await applyAuthPersistence(true);
        const credential = GoogleAuthProvider.credential(response.credential);
        await signInWithCredential(auth, credential);
      } catch (error) {
        if (!cancelled && mountedRef.current) {
          setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
        }
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) {
          setSubmitting(false);
        }
      }
    };

    void loadGoogleIdentityServices()
      .then((api) => {
        if (cancelled) return;
        gisApiRef = api;
        api.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (resp) => {
            void handleCredential(resp);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          context: mode === 'signup' ? 'signup' : 'signin',
          ux_mode: 'popup',
          itp_support: true,
        });

        const host = gisButtonRef.current;
        if (host) {
          host.innerHTML = '';
          const buttonWidth = Math.min(
            400,
            Math.max(240, Math.floor(host.clientWidth || 350))
          );
          api.renderButton(host, {
            type: 'standard',
            theme: 'filled_black',
            size: 'large',
            text: mode === 'signup' ? 'signup_with' : 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: buttonWidth,
          });
          setGisReady(true);
        }

        try {
          api.prompt();
        } catch {
          // One Tap prompt is optional; inline Google button remains active
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGisReady(false);
        }
      });

    return () => {
      cancelled = true;
      try {
        gisApiRef?.cancel();
      } catch {
        // Ignore cleanup errors if GIS is not active
      }
    };
  }, [mode]);

  const handleGoogleSignIn = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setNotice(null);
    setSubmitting(true);
    try {
      await applyAuthPersistence(true);
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setNotice({ tone: 'error', message: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      setNotice({
        tone: 'error',
        message: 'Password must be at least 6 characters.',
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await applyAuthPersistence(true);
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      if (mountedRef.current && !cred.user.emailVerified) {
        switchMode('verify-email');
        setNotice({
          tone: 'info',
          message: 'Please verify your email address before continuing.',
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setNotice(null);

    const cleanName = sanitizeText(fullName, 80);
    const trimmedEmail = email.trim();
    const cleanPhone = normalizePhoneDigits(mobileNumber);

    if (cleanName.length < 2) {
      setNotice({
        tone: 'error',
        message: 'Enter your full name.',
      });
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setNotice({ tone: 'error', message: 'Enter a valid email address.' });
      return;
    }
    if (!isValidPhoneForCode(cleanPhone, countryCode)) {
      setNotice({
        tone: 'error',
        message:
          countryCode === '+91'
            ? 'Enter a 10-digit mobile number.'
            : 'Enter a valid mobile number.',
      });
      return;
    }
    if (password.length < 6) {
      setNotice({
        tone: 'error',
        message: 'Password must be at least 6 characters.',
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await applyAuthPersistence(true);
      const cred = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      await updateProfile(cred.user, { displayName: cleanName });

      try {
        window.sessionStorage.setItem(
          'resq_pending_profile',
          JSON.stringify({
            fullName: cleanName,
            countryCode,
            phoneNumber: cleanPhone,
            profileMode: portalRoleToProfileMode(portalRole),
          })
        );
      } catch {
        // Ignore storage restrictions; onboarding form handles completion
      }

      await sendEmailVerification(cred.user);
      if (mountedRef.current) {
        switchMode('verify-email');
        setNotice({
          tone: 'success',
          message: `Verification link sent to ${trimmedEmail}. Confirm it, then tap Continue.`,
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setNotice({ tone: 'error', message: 'Enter your account email.' });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      if (mountedRef.current) {
        setNotice({
          tone: 'success',
          message: `Reset link sent to ${trimmedEmail}.`,
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      await sendEmailVerification(unverifiedUser);
      if (mountedRef.current) {
        setNotice({
          tone: 'success',
          message: `Verification link re-sent to ${unverifiedUser.email}.`,
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleSwitchAccount = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      try {
        window.sessionStorage.removeItem('resq_pending_profile');
      } catch {
        // Ignore storage restrictions
      }
      if (auth.currentUser) {
        await signOut(auth);
      }
      if (mountedRef.current) {
        switchMode('login');
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleCheckVerified = async () => {
    if (!unverifiedUser || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setNotice(null);
    try {
      await unverifiedUser.reload();
      if (!auth.currentUser?.emailVerified) {
        if (mountedRef.current) {
          setNotice({
            tone: 'info',
            message: 'Email not verified yet. Open the link in your inbox first.',
          });
        }
        return;
      }

      await auth.currentUser.getIdToken(true);

      const rawPending = window.sessionStorage.getItem('resq_pending_profile');
      if (rawPending && auth.currentUser) {
        try {
          const parsed = JSON.parse(rawPending) as {
            fullName: string;
            countryCode: string;
            phoneNumber: string;
            profileMode?: 'patient' | 'responder' | 'hospital';
          };
          await saveUserPrivateProfile(
            {
              uid: auth.currentUser.uid,
              fullName: parsed.fullName,
              email: auth.currentUser.email || '',
              countryCode: parsed.countryCode,
              phoneNumber: parsed.phoneNumber,
              profileMode:
                parsed.profileMode ?? portalRoleToProfileMode(portalRole),
              bloodGroup: 'Unknown',
              emergencyContact: '',
            },
            false
          );
          window.sessionStorage.removeItem('resq_pending_profile');
        } catch {
          // Onboarding form will let user finish profile if needed
        }
      }

      await onVerificationComplete();
    } catch (error) {
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: mapFirebaseAuthError(error) });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const renderNotice = () =>
    notice && (
      <div
        role={notice.tone === 'error' ? 'alert' : 'status'}
        className={`rounded-xl px-3.5 py-2.5 text-[13px] leading-snug ${
          notice.tone === 'error'
            ? 'bg-red-500/12 text-red-300 border border-red-500/25'
            : notice.tone === 'success'
            ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
            : 'bg-zinc-800/80 text-zinc-200 border border-white/10'
        }`}
      >
        {notice.message}
      </div>
    );

  if (mode === 'verify-email') {
    return (
      <div className="space-y-4">
        {unverifiedUser?.email && (
          <p className="text-[13px] text-zinc-400">
            Signed in as <span className="font-medium text-white">{unverifiedUser.email}</span>
          </p>
        )}
        {renderNotice()}
        <button
          type="button"
          onClick={handleCheckVerified}
          disabled={submitting}
          className="h-12 w-full rounded-xl bg-white text-black text-[15px] font-semibold transition-colors hover:bg-zinc-200 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Checking…' : 'Continue'}
        </button>
        <div className="flex items-center justify-between text-[13px] text-zinc-400">
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={submitting}
            className="min-h-[44px] font-medium text-white hover:underline cursor-pointer"
          >
            Resend email
          </button>
          <button
            type="button"
            onClick={handleSwitchAccount}
            disabled={submitting}
            className="min-h-[44px] inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'forgot') {
    return (
      <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="resq-reset-email" className="sr-only">
            Email address
          </label>
          <input
            id="resq-reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (notice) setNotice(null);
            }}
            placeholder="name@example.com"
            className="h-12 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-4 text-[15px] text-white placeholder-zinc-400 transition-colors focus:border-white focus:outline-none"
          />
        </div>

        {renderNotice()}

        <button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded-xl bg-white text-black text-[15px] font-semibold transition-colors hover:bg-zinc-200 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Sending…' : 'Send reset link'}
        </button>

        <button
          type="button"
          onClick={() => switchMode('login')}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 text-[13px] text-zinc-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to sign in</span>
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={mode === 'signup' ? handleSignupSubmit : handleLoginSubmit}
      noValidate
      className="space-y-3.5"
    >
      {mode === 'signup' && (
        <div>
          <label htmlFor="resq-fullname" className="sr-only">
            Full name
          </label>
          <input
            id="resq-fullname"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (notice) setNotice(null);
            }}
            placeholder="Full name"
            className="h-12 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-4 text-[15px] text-white placeholder-zinc-400 transition-colors focus:border-white focus:outline-none"
          />
        </div>
      )}

      <div>
        <label htmlFor="resq-email" className="sr-only">
          Email address
        </label>
        <input
          id="resq-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (notice) setNotice(null);
          }}
          placeholder="Email address"
          className="h-12 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-4 text-[15px] text-white placeholder-zinc-400 transition-colors focus:border-white focus:outline-none"
        />
      </div>

      {mode === 'signup' && (
        <div className="flex items-center h-12 rounded-xl bg-[#1B1B1E] border border-transparent focus-within:border-white transition-colors">
          <select
            aria-label="Country code"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="h-full bg-transparent pl-3.5 pr-2 text-[14px] font-medium text-white focus:outline-none cursor-pointer"
          >
            {COUNTRY_CODES.map((code) => (
              <option key={code} value={code} className="bg-[#111113] text-white">
                {code}
              </option>
            ))}
          </select>
          <span aria-hidden="true" className="h-5 w-px bg-white/10" />
          <label htmlFor="resq-mobile" className="sr-only">
            Mobile number
          </label>
          <input
            id="resq-mobile"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={mobileNumber}
            onChange={(e) => {
              setMobileNumber(e.target.value.replace(/[^\d]/g, '').slice(0, 15));
              if (notice) setNotice(null);
            }}
            placeholder="Mobile number"
            className="h-full w-full min-w-0 bg-transparent px-3 text-[15px] text-white placeholder-zinc-400 focus:outline-none"
          />
        </div>
      )}

      <div className="relative flex items-center h-12 rounded-xl bg-[#1B1B1E] border border-transparent focus-within:border-white transition-colors">
        <label htmlFor="resq-password" className="sr-only">
          Password
        </label>
        <input
          id="resq-password"
          type={showPassword ? 'text' : 'password'}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (notice) setNotice(null);
          }}
          placeholder="Password"
          className="h-full w-full min-w-0 bg-transparent pl-4 pr-12 text-[15px] text-white placeholder-zinc-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-0.5 inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {mode === 'login' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="inline-flex min-h-[44px] items-center px-1 text-[13px] text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            Forgot password?
          </button>
        </div>
      )}

      {renderNotice()}

      <button
        type="submit"
        disabled={submitting}
        className="h-12 w-full rounded-xl bg-white text-black text-[15px] font-semibold transition-colors hover:bg-zinc-200 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
      >
        {submitting
          ? mode === 'signup'
            ? 'Creating account…'
            : 'Signing in…'
          : mode === 'signup'
          ? 'Create account'
          : 'Continue'}
      </button>

      <div className="relative flex items-center py-2">
        <div className="flex-grow border-t border-white/[0.08]" />
        <span className="mx-3 text-[12px] text-zinc-400">or</span>
        <div className="flex-grow border-t border-white/[0.08]" />
      </div>

      {GOOGLE_CLIENT_ID && (
        <div
          className={`flex min-h-[48px] w-full items-center justify-center overflow-hidden rounded-xl transition-opacity ${
            gisReady ? 'block' : 'hidden'
          } ${submitting ? 'pointer-events-none opacity-50' : ''}`}
          ref={gisButtonRef}
        />
      )}

      {(!GOOGLE_CLIENT_ID || !gisReady) && (
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#1B1B1E] border border-white/[0.08] px-4 text-[14px] font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
            />
            <path
              fill="#34A853"
              d="M3.5 7.6l3.2 2.3C7.6 8 9.6 6.6 12 6.6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.6z"
            />
            <path
              fill="#FBBC05"
              d="M12 21.6c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.6-1.9 1-3.3 1-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.6 3.1 4.8 5.2 8.6 5.2z"
            />
            <path
              fill="#4285F4"
              d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.1 3.2l2.9 2.4c1.7-1.6 3-4.1 3-7.9z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>
      )}

      <div className="pt-2 flex items-center justify-center gap-1.5 text-[13px] text-zinc-400">
        <span>
          {mode === 'signup'
            ? 'Already have an account?'
            : 'New to RESQ?'}
        </span>
        <button
          type="button"
          onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
          className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-white hover:underline cursor-pointer"
        >
          {mode === 'signup' ? 'Sign in' : 'Create account'}
        </button>
      </div>
    </form>
  );
};
