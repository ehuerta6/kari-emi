import React, { useState } from 'react';
import { Lock, Mail, ArrowRight, KeyRound, Coffee } from 'lucide-react';
import { useStore } from '../data/store';

export const LoginScreen: React.FC = () => {
  const {
    login,
    quickLogin,
    requestPasswordReset,
    isLocalDemo,
    isBackendConfigured,
    syncError,
  } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Could not sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await requestPasswordReset(resetEmail);
    setResetFeedback(res);
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand-row">
          <img
            src="/logo-192.png"
            alt="Kari + Emi logo"
            className="login-logo"
            width={56}
            height={56}
          />
          <div>
            <span className="login-badge">
              <Coffee size={14} />
              {isLocalDemo ? 'Local dev mode · Mock data' : 'Just the two of us'}
            </span>
            <h1 className="login-title">
              Kari <span>+</span> Emi
            </h1>
          </div>
        </div>
        <p className="login-subtitle">
          A cozy private corner for our plans, timeline, reviews, and favorites.
        </p>

        {!isBackendConfigured && !isLocalDemo && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            Supabase Auth is not configured for this build. Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in Vercel environment variables.
          </div>
        )}

        {isLocalDemo && (
          <>
            <div className="quick-login-row">
              <button
                type="button"
                className="quick-login-btn kari"
                onClick={() => quickLogin('kari')}
                data-testid="quick-login-kari"
              >
                <span className="avatar-monogram kari !w-9 !h-9 !text-[0.95rem]" aria-hidden="true">
                  K
                </span>
                <div>
                  <strong>Enter as Kari</strong>
                  <span>Local demo</span>
                </div>
              </button>
              <button
                type="button"
                className="quick-login-btn emi"
                onClick={() => quickLogin('emi')}
                data-testid="quick-login-emi"
              >
                <span className="avatar-monogram !w-9 !h-9 !text-[0.95rem]" aria-hidden="true">
                  E
                </span>
                <div>
                  <strong>Enter as Emi</strong>
                  <span>Local demo</span>
                </div>
              </button>
            </div>
            <div className="divider-label">or sign in with email</div>
          </>
        )}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required={!isLocalDemo}
            />
            <span className="field-hint">
              Private access for Kari and Emi only. Public sign-up is disabled.
            </span>
          </div>

          {(error || syncError) && (
            <div className="form-error" role="alert">
              {error ?? syncError}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || (!isBackendConfigured && !isLocalDemo)}
          >
            <Lock size={15} />
            {submitting ? 'Signing in...' : 'Sign in'}
            <ArrowRight size={15} />
          </button>
        </form>

        <div style={{ marginTop: 14, textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setShowReset((v) => !v);
              setResetFeedback(null);
            }}
          >
            <KeyRound size={14} />
            Forgot your password?
          </button>
        </div>

        {showReset && (
          <form
            className="form-grid"
            style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}
            onSubmit={handleResetSubmit}
          >
            <div className="field">
              <label htmlFor="reset-email">Recover by email</label>
              <input
                id="reset-email"
                type="email"
                className="input"
                placeholder="Your registered email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>
            {resetFeedback && (
              <div className={resetFeedback.ok ? 'form-info' : 'form-error'} role="status">
                {resetFeedback.message}
              </div>
            )}
            <button type="submit" className="btn btn-secondary btn-sm">
              <Mail size={14} />
              Send recovery link
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
