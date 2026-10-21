'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { GoogleReCaptchaProvider, useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import { CircleAlert, Check, Eye, EyeOff } from 'lucide-react';
import { passwordConfirmSchema } from '@/lib/schemas/password';
import PasswordStrengthIndicator from '@/components/PasswordStrengthIndicator';
import { callbackPathFromSearch } from '@/utils/safe-redirect';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: 'Credenciales incorrectas',
  SessionRequired: 'Sesión requerida',
  OAuthSignin: 'Error al iniciar sesión con Google',
  OAuthCallback: 'Error al iniciar sesión con Google',
  OAuthAccountNotLinked: 'Esta cuenta ya existe con otro método de inicio de sesión',
};

const POST_LOGIN_FALLBACK_PATH = '/feed';
const MAX_NAME_LENGTH = 50;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

const FIELD_CLASS =
  'w-full rounded-lg border border-ink/10 bg-field px-4 py-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';
const LABEL_CLASS = 'mb-1 block text-meta font-medium';
const TOGGLE_CLASS =
  'absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-ink/70 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';

interface PasswordToggleProps {
  readonly visible: boolean;
  readonly onToggle: () => void;
}

function PasswordToggle({ visible, onToggle }: PasswordToggleProps) {
  const Icon = visible ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      className={TOGGLE_CLASS}
    >
      <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}

function submitLabel(isRegistering: boolean, busy: boolean): string {
  if (isRegistering) return busy ? 'Registrando…' : 'Registrar';
  return busy ? 'Entrando…' : 'Entrar';
}

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [cooldownEnd, setCooldownEnd] = useState<number | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const { executeRecaptcha } = useGoogleReCaptcha();
  const router = useRouter();

  useEffect(() => {
    if (!cooldownEnd) return;
    const interval = setInterval(() => {
      const remaining = Math.ceil((cooldownEnd - Date.now()) / MS_PER_SECOND);
      if (remaining <= 0) {
        setCooldownEnd(null);
        setError('');
      } else {
        const minutes = Math.floor(remaining / SECONDS_PER_MINUTE);
        const seconds = remaining % SECONDS_PER_MINUTE;
        setError(`Demasiados intentos. Espera ${minutes}:${seconds.toString().padStart(2, '0')}`);
      }
    }, MS_PER_SECOND);
    return () => clearInterval(interval);
  }, [cooldownEnd]);

  useEffect(() => {
    setError('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [isRegistering]);

  useEffect(() => {
    router.prefetch(callbackPathFromSearch(globalThis.location.search, POST_LOGIN_FALLBACK_PATH));
  }, [router]);

  const handleRegister = async (): Promise<void> => {
    const displayName = name.trim();
    if (displayName && displayName.length > MAX_NAME_LENGTH) {
      setError('El nombre no puede exceder los 50 caracteres');
      return;
    }

    const passwordValidation = passwordConfirmSchema.safeParse({ password, confirmPassword });
    if (!passwordValidation.success) {
      const fieldErrors = passwordValidation.error.flatten().fieldErrors;
      const firstError = fieldErrors.password?.[0] ?? fieldErrors.confirmPassword?.[0] ?? 'Contraseña inválida';
      setError(firstError);
      return;
    }

    if (!executeRecaptcha) {
      setError('reCAPTCHA no disponible');
      return;
    }
    const token = await executeRecaptcha('login_register');

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, token, name: displayName }),
    });

    const data: { message?: string; bsy_id?: string; errors?: Record<string, string[]> } = await res.json();

    if (!res.ok) {
      if (data.errors?.password?.length) {
        setError(data.errors.password[0]);
      } else {
        throw new Error(data.message ?? 'Error al registrarse');
      }
      return;
    }

    setMessage(`Registro exitoso. Tu identificador es ${data.bsy_id}. Por favor, inicia sesión.`);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setName('');
    setIsRegistering(false);
  };

  /** Only asked after a failed attempt: the server enforces the lockout itself, this just shows the countdown. */
  const lockoutRemainingSeconds = async (): Promise<number> => {
    const lockoutRes = await fetch('/api/auth/check-lockout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!lockoutRes.ok) return 0;
    const lockoutData: { locked: boolean; remainingSeconds: number } = await lockoutRes.json();
    return lockoutData.locked ? lockoutData.remainingSeconds : 0;
  };

  const handleLogin = async (): Promise<void> => {
    const result = await signIn('credentials', {
      redirect: false,
      email,
      password,
    });

    if (result?.error) {
      const remainingSeconds = await lockoutRemainingSeconds();
      if (remainingSeconds > 0) {
        setCooldownEnd(Date.now() + remainingSeconds * MS_PER_SECOND);
        return;
      }
      throw new Error(AUTH_ERROR_MESSAGES[result.error] ?? 'Ha ocurrido un error al iniciar sesión');
    }

    // signIn() already loaded the new session into SessionProvider, so a
    // client-side navigation is enough: no full reload, no second session
    // fetch and no detour through the landing page.
    setSigningIn(true);
    router.replace(callbackPathFromSearch(globalThis.location.search, POST_LOGIN_FALLBACK_PATH));
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();

    if (cooldownEnd || submitting || signingIn) return;
    setMessage('');
    setError('');
    setSubmitting(true);

    try {
      if (isRegistering) {
        await handleRegister();
      } else {
        await handleLogin();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ha ocurrido un error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    await signIn('google', {
      callbackUrl: callbackPathFromSearch(globalThis.location.search, POST_LOGIN_FALLBACK_PATH),
    });
  };

  const handleGuestMode = (): void => {
    globalThis.location.href = '/guest';
  };

  const activeTab = isRegistering ? 'register' : 'login';
  const tabClass = (active: boolean): string =>
    `flex-1 border-b-2 py-3 text-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 ${
      active ? 'border-ink text-ink' : 'border-transparent text-ink/70 hover:text-ink'
    }`;

  return (
    <div className="w-full max-w-md">
      <div role="tablist" aria-label="Método de acceso" className="flex border-b border-ink/10">
        <button
          role="tab"
          id="tab-login"
          aria-selected={activeTab === 'login'}
          aria-controls="panel-login"
          onClick={() => setIsRegistering(false)}
          className={tabClass(activeTab === 'login')}
        >
          Entrar
        </button>
        <button
          role="tab"
          id="tab-register"
          aria-selected={activeTab === 'register'}
          aria-controls="panel-register"
          onClick={() => setIsRegistering(true)}
          className={tabClass(activeTab === 'register')}
        >
          Registrar
        </button>
        <button
          role="tab"
          id="tab-guest"
          aria-selected={false}
          onClick={handleGuestMode}
          className={tabClass(false)}
        >
          Invitado
        </button>
      </div>

      <div
        role="tabpanel"
        id={activeTab === 'login' ? 'panel-login' : 'panel-register'}
        aria-labelledby={activeTab === 'login' ? 'tab-login' : 'tab-register'}
        className="py-8"
      >
        {error && (
          <div id="form-error" role="alert" className="mb-6 flex items-start gap-2 font-medium">
            <CircleAlert size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div role="status" className="mb-6 flex items-start gap-2 font-medium">
            <Check size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="mb-6 w-full rounded-full border border-ink px-4 py-3 font-medium text-ink transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
        >
          Continuar con Google
        </button>

        <p className="mb-6 text-center text-meta text-ink/70">o</p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-4">
            <label htmlFor="email" className={LABEL_CLASS}>Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={FIELD_CLASS}
              placeholder="tu@email.com"
              required
              aria-required="true"
              aria-describedby={error ? 'form-error' : undefined}
              autoComplete="email"
            />
          </div>

          <div className="mb-4">
            <label htmlFor="password" className={LABEL_CLASS}>Contraseña</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${FIELD_CLASS} pr-12`}
                placeholder={isRegistering ? 'Mín. 8 caracteres' : 'Tu contraseña'}
                required
                aria-required="true"
                aria-describedby={error ? 'form-error' : undefined}
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
              />
              <PasswordToggle visible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
            </div>
            {isRegistering && <PasswordStrengthIndicator password={password} />}
          </div>

          {isRegistering && (
            <>
              <div className="mb-4">
                <label htmlFor="confirmPassword" className={LABEL_CLASS}>Confirmar contraseña</label>
                <div className="relative">
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`${FIELD_CLASS} pr-12`}
                    placeholder="Repite tu contraseña"
                    required
                    aria-required="true"
                    autoComplete="new-password"
                  />
                  <PasswordToggle
                    visible={showConfirmPassword}
                    onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
                  />
                </div>
              </div>

              <div className="mb-6">
                <label htmlFor="name" className={LABEL_CLASS}>Nombre (opcional)</label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={FIELD_CLASS}
                  placeholder="¿Cómo quieres que te llamemos?"
                  maxLength={50}
                  autoComplete="name"
                />
                <p className="mt-1 text-meta tabular-nums text-ink/70">{name.length}/50 caracteres</p>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={cooldownEnd !== null || submitting || signingIn}
            aria-busy={submitting || signingIn}
            className="w-full rounded-full bg-ink px-4 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitLabel(isRegistering, submitting || signingIn)}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4 text-ink">
      <div className="mb-2 flex flex-col items-center justify-center gap-3">
        <img
          src="/logo-bw.svg"
          alt="BESHY"
          width={120}
          height={120}
          className="h-16 w-auto"
          style={{ filter: 'var(--tint-ink)' }}
        />
        <img
          src="/Whisper.svg"
          alt="Whisper"
          width={300}
          height={80}
          className="h-12 w-auto"
          style={{ filter: 'var(--tint-ink)' }}
        />
      </div>
      <p className="mb-10 font-reading text-ink/70">Susurra tu progreso en silencio.</p>

      <GoogleReCaptchaProvider
        reCaptchaKey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''}
        scriptProps={{
          async: true,
          defer: true,
          appendTo: 'head',
        }}
      >
        <LoginForm />
      </GoogleReCaptchaProvider>

      <p className="mt-8 max-w-md text-center text-meta text-ink/70">
        Usamos datos anónimos para hábitos, no compartimos con terceros.
      </p>
    </main>
  );
}
