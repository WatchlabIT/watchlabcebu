import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import WatchLabLogo from '../components/WatchLabLogo';

const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated, loading: authLoading, portalUnlocked, portalChecking } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const turnstileContainerRef = useRef(null);
  const turnstileWidgetIdRef = useRef(null);

  // Prevent search engines from indexing the portal page
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  // Load Cloudflare Turnstile only when unlocked and VITE_TURNSTILE_SITE_KEY is configured
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !portalUnlocked) return;

    const renderWidget = () => {
      if (!window.turnstile || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current !== null) return;
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => setTurnstileToken(token || ''),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken('')
      });
    };

    if (window.turnstile) {
      renderWidget();
      return;
    }

    const existingScript = document.querySelector('script[data-turnstile="true"]');
    if (existingScript) {
      existingScript.addEventListener('load', renderWidget);
      return () => existingScript.removeEventListener('load', renderWidget);
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = 'true';
    script.onload = renderWidget;
    document.head.appendChild(script);

    return () => {
      if (window.turnstile && turnstileWidgetIdRef.current !== null) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore widget cleanup errors
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [portalUnlocked]);

  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (authLoading || portalChecking) {
    return (
      <div style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
        <div className="spin" style={{ width: '36px', height: '36px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--maroon-primary)', borderRadius: '50%' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 600 }}>Verifying Access...</div>
      </div>
    );
  }

  // Silently redirect away unless unlocked via the server-verified secret link
  if (!portalUnlocked) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the security verification challenge.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await login(email, password, turnstileToken);
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check credentials.');
      if (window.turnstile && turnstileWidgetIdRef.current !== null) {
        try {
          window.turnstile.reset(turnstileWidgetIdRef.current);
        } catch {
          // Ignore reset errors
        }
        setTurnstileToken('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: 'calc(100vh - 160px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 16px'
    }}>
      <div className="glass-card" style={{
        maxWidth: '440px',
        width: '100%',
        padding: '40px',
        borderRadius: '24px',
        border: '1px solid var(--border-subtle)'
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
            <WatchLabLogo size={64} />
          </div>
          <h1 className="font-serif gradient-text" style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '6px' }}>
            WatchLab Admin Portal
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Owner Sign-In for Watch Catalog Management
          </p>
        </div>

        {/* Error Notification */}
        {error && (
          <div style={{
            padding: '12px 16px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#F87171',
            fontSize: '0.88rem',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '24px'
          }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Admin Email</label>
            <div style={{ position: 'relative' }}>
              <Mail size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="email"
                required
                autoComplete="username"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '42px' }}
                placeholder="Email"
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: TURNSTILE_SITE_KEY ? '20px' : '28px' }}>
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="password"
                required
                autoComplete="current-password"
                maxLength={200}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '42px' }}
                placeholder="Password"
              />
            </div>
          </div>

          {TURNSTILE_SITE_KEY && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
              <div ref={turnstileContainerRef} />
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)}
            className="btn btn-red"
            style={{ width: '100%', padding: '14px', fontSize: '1rem', borderRadius: '30px' }}
          >
            {loading ? 'Authenticating...' : 'Sign In To Dashboard'}
          </button>
        </form>
        <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          🔒 Restricted access. Protected owner portal for WatchLab Cebu.
        </div>
      </div>
    </div>
  );
}
