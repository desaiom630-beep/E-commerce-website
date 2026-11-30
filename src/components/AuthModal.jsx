import { useState } from 'react';
import { LogOut, Mail, User, X } from 'lucide-react';
import './AuthModal.css';

export default function AuthModal({ isOpen, user, onClose, onSubmit, onSignOut }) {
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    try {
      await onSubmit({
        mode,
        name: formData.get('name'),
        email: formData.get('email'),
        password: formData.get('password'),
      });
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <section className="auth-panel" onClick={(event) => event.stopPropagation()}>
        <button className="auth-close" onClick={onClose} aria-label="Close"><X size={22} /></button>
        {user ? (
          <div className="auth-account">
            <div className="auth-icon"><User size={28} /></div>
            <p className="auth-eyebrow">YOUR ACCOUNT</p>
            <h2>{user.name}</h2>
            <p className="auth-email"><Mail size={16} />{user.email}</p>
            <span className="account-role">{user.role === 'admin' ? 'Administrator' : 'Customer'}</span>
            <button className="auth-submit" onClick={onSignOut}><LogOut size={17} /> Sign out</button>
          </div>
        ) : (
          <>
            <p className="auth-eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'JOIN NEXUSMART'}</p>
            <h2>{mode === 'login' ? 'Sign in to your account' : 'Create your account'}</h2>
            <p className="auth-subtitle">A secure account keeps your orders in one place.</p>
            <form onSubmit={handleSubmit} className="auth-form">
              {mode === 'register' && (
                <label>Full name<input name="name" autoComplete="name" required minLength="2" /></label>
              )}
              <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
              <label>Password<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" required /></label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" disabled={isSubmitting}>
                {isSubmitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <p className="auth-switch">
              {mode === 'login' ? 'New to NexusMart?' : 'Already have an account?'}
              <button onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login'); }}>
                {mode === 'login' ? 'Create account' : 'Sign in'}
              </button>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
