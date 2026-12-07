import React, { useState } from 'react';
import { useStore } from '../data/store';

export const ResetPasswordScreen: React.FC = () => {
  const { currentUserId, changeRecoveredPassword, logout } = useStore();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    if (password !== confirmation) {
      setError('Those passwords don’t match.');
      return;
    }

    setError(null);
    setPending(true);
    try {
      const failure = await changeRecoveredPassword(password);
      if (failure) {
        setError(failure);
        return;
      }
      setSaved(true);
      setPassword('');
      setConfirmation('');
      await logout();
    } catch {
      setError('Could not update your password. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="login-shell">
      <div className="login-card">
        <h1 className="login-title">Reset your password</h1>
        {saved ? (
          <p role="status">Your password is updated. You can sign in with it now.</p>
        ) : !currentUserId ? (
          <p role="status">This link is expired or unavailable. Request a new one from sign in.</p>
        ) : (
          <form className="form-grid" onSubmit={submit}>
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" className="input" type="password" autoComplete="new-password"
                value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <input id="confirm-password" className="input" type="password" autoComplete="new-password"
                value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        )}
        <a className="btn btn-ghost" href="/">Back to sign in</a>
      </div>
    </main>
  );
};
