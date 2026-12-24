import { X, Loader2, Mail } from './FreehandIcons';
import { useEffect, useState } from 'react';
import {
  API_URL,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/cloud';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (message: string) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setGoogleEnabled(false);
    void fetch(API_URL + '/providers', { signal: controller.signal })
      .then((res) => res.ok ? res.json() : null)
      .then((providers) => {
        if (!controller.signal.aborted) setGoogleEnabled(providers?.google === true);
      })
      .catch(() => {}); // Email remains available if the provider check fails.
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onAuthenticated('Signed in with Google — MongoDB sync active');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(email, password, name);
        onAuthenticated('Account created — MongoDB sync active');
      } else {
        await signInWithEmail(email, password);
        onAuthenticated('Signed in — MongoDB sync active');
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-[2px] md:items-center md:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md overflow-hidden rounded-t-2xl border border-edge bg-surface shadow-xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-edge px-5 py-4">
          <div>
            <h2 id="auth-modal-title" className="text-base font-semibold text-label">
              {mode === 'login' ? 'Sign in to smritiii' : 'Create smritiii account'}
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              Synced via MongoDB
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="rounded-lg p-1.5 text-secondary hover:bg-tint hover:text-label"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={googleLoading || submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-edge bg-surface px-4 text-sm font-medium text-label transition-colors hover:bg-tint disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="currentColor"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-edge" />
                <span className="mx-3 text-[11px] font-medium uppercase tracking-wide text-secondary">
                  or with email
                </span>
                <div className="flex-grow border-t border-edge" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="text-xs font-medium text-label">
                  Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="mt-1 h-9 w-full rounded-lg border border-edge px-3 text-sm focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="text-xs font-medium text-label">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 h-9 w-full rounded-lg border border-edge px-3 text-sm focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="text-xs font-medium text-label">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
                className="mt-1 h-9 w-full rounded-lg border border-edge px-3 text-sm focus:border-emphasis focus:outline-none focus:ring-2 focus:ring-emphasis"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-edge bg-tint px-3 py-2 text-xs text-label notice"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-action px-4 text-sm font-medium text-action-label transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Mail className="h-4 w-4" aria-hidden="true" />
              )}
              {mode === 'login' ? 'Sign in with Email' : 'Create account'}
            </button>
          </form>

          <div className="flex items-center justify-between pt-1 text-xs text-label">
            <button
              type="button"
              onClick={() => {
                setMode((m) => (m === 'login' ? 'register' : 'login'));
                setError('');
              }}
              className="font-medium text-emphasis hover:underline"
            >
              {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
            </button>
            <span className="truncate font-mono text-[10px] text-secondary" title={API_URL}>
              {API_URL}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
