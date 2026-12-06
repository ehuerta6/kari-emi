import React, { useState } from 'react';
import { Lock, Mail, ArrowRight, KeyRound, Coffee } from 'lucide-react';
import { useStore } from '../data/store';

export const LoginScreen: React.FC = () => {
  const { login, quickLogin, requestPasswordReset } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error ?? 'Could not sign in.');
    }
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResetFeedback(requestPasswordReset(resetEmail));
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <span className="login-badge">
          <Coffee size={14} />
          Just the two of us
        </span>

        <h1 className="login-title">
          Kari <span>+</span> Emi
        </h1>
        <p className="login-subtitle">
          A cozy private corner for our plans, memories, reviews, and favorites.
        </p>

        <div className="quick-login-row">
          <button
            type="button"
            className="quick-login-btn"
            onClick={() => quickLogin('kari')}
            data-testid="quick-login-kari"
          >
            <strong>Sign in as Kari</strong>
            <span>kari@kariemi.app</span>
          </button>
          <button
            type="button"
            className="quick-login-btn"
            onClick={() => quickLogin('emi')}
            data-testid="quick-login-emi"
          >
            <strong>Sign in as Emi</strong>
            <span>emi@kariemi.app</span>
          </button>
        </div>

        <div className="divider-label">or use email and password</div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="kari@kariemi.app"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              required
            />
            <span className="field-hint">
              Local demo: kari123 / emi123. Only Kari and Emi have access.
            </span>
          </div>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary">
            <Lock size={15} />
            Sign in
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
            style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}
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
