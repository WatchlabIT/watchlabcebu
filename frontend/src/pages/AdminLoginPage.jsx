import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { Lock, Mail, AlertCircle, ArrowLeft, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import WatchLabLogo from '../components/WatchLabLogo';

const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const {
    login,
    isAuthenticated,
    justLoggedIn,
    markJustLoggedIn,
    enteredViaSecretLink,
    clearSecretEntry,
    loading: authLoading,
    portalUnlocked,
    portalChecking
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [loginPhase, setLoginPhase] = useState('idle'); // 'idle' | 'success' | 'morph'
  const [error, setError] = useState(null);

  const loginSuccess = loginPhase !== 'idle';
  const displaySuccess = loginSuccess || (isAuthenticated && enteredViaSecretLink);
  const isMorphing = loginPhase === 'morph';

  const turnstileContainerRef = useRef(null);
  const turnstileWidgetIdRef = useRef(null);

  // Trigger the same two-stage transition when an already-logged-in admin opens the secret link
  useEffect(() => {
    if (!authLoading && isAuthenticated && enteredViaSecretLink && loginPhase === 'idle') {
      markJustLoggedIn();
      clearSecretEntry();
      setLoginPhase('success');
    }
  }, [authLoading, isAuthenticated, enteredViaSecretLink, loginPhase, markJustLoggedIn, clearSecretEntry]);

  // Drive Stage 1 (success message window) -> Stage 2 (left-to-right sidebar morph) -> /admin/dashboard
  useEffect(() => {
    if (loginPhase === 'idle') return;

    const prefersReduced = typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (loginPhase === 'success') {
      const timer = setTimeout(() => {
        if (prefersReduced) {
          navigate('/admin/dashboard', { replace: true });
        } else {
          setLoginPhase('morph');
        }
      }, prefersReduced ? 180 : 950);
      return () => clearTimeout(timer);
    }

    if (loginPhase === 'morph') {
      const timer = setTimeout(() => {
        navigate('/admin/dashboard', { replace: true });
      }, 730);
      return () => clearTimeout(timer);
    }
  }, [loginPhase, navigate]);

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
    if (!TURNSTILE_SITE_KEY || !portalUnlocked || displaySuccess) return;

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
  }, [portalUnlocked, displaySuccess]);

  // Allow the smooth login-success morph animation to play before switching routes
  if (isAuthenticated && !displaySuccess && !justLoggedIn) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if ((authLoading || portalChecking) && !displaySuccess) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        background: 'radial-gradient(circle at 50% 25%, rgba(127, 29, 29, 0.08) 0%, #F9FAFB 65%)'
      }}>
        <div className="spin" style={{ width: '36px', height: '36px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--maroon-primary)', borderRadius: '50%' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 600 }}>Verifying Access...</div>
      </div>
    );
  }

  // Silently redirect away unless unlocked via the server-verified secret link
  if (!portalUnlocked && !displaySuccess && !isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (displaySuccess) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the security verification challenge.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await login(email, password, turnstileToken);
      setLoginPhase('success');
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
    <div className={`portal-login-screen ${isMorphing ? 'is-morphing' : displaySuccess ? 'is-success' : ''}`}>
      {/* Morphing Navigation Bar (only starts sliding in from left AFTER the success message window finishes) */}
      <div className={`portal-morph-nav ${isMorphing ? 'is-active' : ''}`} aria-hidden="true">
        <div className="portal-morph-brand">
          <div className="portal-morph-logo">
            <WatchLabLogo size={42} />
          </div>
          <div className="portal-morph-title">
            <span>Watch Lab</span>{' '}<span>Cebu</span>
          </div>
        </div>
        <div className="portal-morph-links">
          <span className="portal-morph-pill is-active">Inventory</span>
          <span className="portal-morph-pill">Watch brands</span>
          <span className="portal-morph-pill">Featured transactions</span>
          <span className="portal-morph-pill">About page</span>
        </div>
      </div>

      {/* Centered Card / Success Window */}
      <div className={`portal-login-card ${isMorphing ? 'is-morphing' : displaySuccess ? 'is-success' : ''}`}>
        {displaySuccess ? (
          <div className="portal-success-content" role="status" aria-live="polite">
            <div className="portal-success-ring">
              <Check size={34} strokeWidth={3} aria-hidden="true" />
            </div>
            <h1 className="portal-success-title">Login successful</h1>
            <p className="portal-success-subtitle">Opening your Watch Lab dashboard...</p>
            <div className="portal-success-progress">
              <span />
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '28px' }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                <div style={{
                  borderRadius: '50%',
                  padding: '3px',
                  background: 'var(--maroon-gradient)',
                  boxShadow: '0 8px 20px rgba(127, 29, 29, 0.25)',
                  display: 'inline-flex'
                }}>
                  <WatchLabLogo size={64} />
                </div>
              </div>
              <h1 className="font-serif gradient-text" style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '6px' }}>
                WatchLab Admin Portal
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                Owner Sign-In for Watch Catalog Management
              </p>
            </div>

            {/* Error Notification */}
            {error && (
              <div
                role="alert"
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#991B1B',
                  fontSize: '0.88rem',
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  marginBottom: '20px'
                }}
              >
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit}>
              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label className="form-label" htmlFor="admin-login-email">Admin Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={18} color="var(--text-muted)" aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    id="admin-login-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="username"
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '42px', minHeight: '46px', borderRadius: '10px' }}
                    placeholder="Email"
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: TURNSTILE_SITE_KEY ? '20px' : '24px' }}>
                <label className="form-label" htmlFor="admin-login-password">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} color="var(--text-muted)" aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    id="admin-login-password"
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    maxLength={200}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '42px', minHeight: '46px', borderRadius: '10px' }}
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
                className="btn btn-maroon"
                style={{ width: '100%', padding: '14px', minHeight: '48px', fontSize: '0.98rem', borderRadius: '12px' }}
              >
                {loading ? 'Authenticating...' : 'Sign In To Dashboard'}
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Restricted access • WatchLab Cebu Owner Portal
            </div>
          </>
        )}
      </div>

      {!displaySuccess && (
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.88rem',
            fontWeight: 600,
            color: 'var(--maroon-primary)',
            textDecoration: 'none'
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Watch Lab Cebu</span>
        </Link>
      )}
    </div>
  );
}
