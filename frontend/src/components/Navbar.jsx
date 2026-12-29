import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ShieldCheck, LogOut, LayoutDashboard, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import WatchLabBrand from './WatchLabBrand';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') closeMobileMenu();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, isClosing]);

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Watch Collection', path: '/collection' },
    { name: 'Transactions', path: '/transactions' },
    { name: 'About Watch Lab', path: '/about' }
  ];

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    if (path.startsWith('/#')) return false;
    return location.pathname.startsWith(path);
  };

  const closeMobileMenu = () => {
    if (!mobileOpen || isClosing) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setMobileOpen(false);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 360);
  };

  const toggleMobileMenu = () => {
    if (mobileOpen) {
      closeMobileMenu();
    } else {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsClosing(false);
      setMobileOpen(true);
    }
  };

  const handleNavClick = (path) => {
    closeMobileMenu();
    if (path.startsWith('/#')) {
      if (location.pathname !== '/') {
        navigate('/');
        setTimeout(() => {
          const el = document.getElementById('new-arrivals');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      } else {
        const el = document.getElementById('new-arrivals');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 1000,
      background: 'linear-gradient(135deg, rgba(74, 9, 9, 0.96) 0%, rgba(120, 16, 16, 0.94) 50%, rgba(55, 6, 6, 0.98) 100%)',
      backdropFilter: 'blur(16px) saturate(180%)',
      WebkitBackdropFilter: 'blur(16px) saturate(180%)',
      boxShadow: '0 8px 32px rgba(40, 5, 5, 0.35)',
      borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
      transition: 'all 0.3s ease'
    }}>
      {/* Animated Light Beam Accent Bar */}
      <div className="nav-shimmer-line" />

      <div className="container" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: '72px'
      }}>
        {/* Brand Logo */}
        <Link to="/" className="brand-logo-link" aria-label="Watch Lab Cebu Home" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          <WatchLabBrand height={38} />
        </Link>

        {/* Desktop Navigation */}
        <nav style={{ display: 'none', gap: '10px', alignItems: 'center' }} className="desktop-nav">
          {navLinks.map((link) => {
            const active = isActive(link.path);
            return (
              <Link
                key={link.name}
                to={link.path}
                onClick={() => handleNavClick(link.path)}
                className={`nav-pill-item ${active ? 'active' : ''}`}
                style={{
                  textDecoration: 'none',
                  color: '#FFFFFF',
                  fontWeight: active ? 700 : 500,
                  fontSize: '0.92rem',
                  padding: '8px 18px',
                  borderRadius: '20px',
                  transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: active
                    ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.25) 0%, rgba(255, 255, 255, 0.12) 100%)'
                    : 'transparent',
                  border: active ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid transparent',
                  boxShadow: active ? '0 4px 15px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.4)' : 'none',
                  backdropFilter: active ? 'blur(8px)' : 'none'
                }}
              >
                {link.name}
              </Link>
            );
          })}
        </nav>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {/* Mobile Hamburger Toggle */}
          <button
            onClick={toggleMobileMenu}
            aria-label="Toggle menu"
            className="mobile-toggle mobile-toggle-btn"
            style={{
              background: (mobileOpen && !isClosing) ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              borderRadius: '12px',
              color: '#FFFFFF',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: (mobileOpen && !isClosing) ? 'rotate(180deg)' : 'rotate(0deg)',
              boxShadow: (mobileOpen && !isClosing) ? '0 0 12px rgba(255, 255, 255, 0.4)' : 'none'
            }}
          >
            {(mobileOpen && !isClosing) ? <X size={24} color="#FFFFFF" /> : <Menu size={24} color="#FFFFFF" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu & Real Full-Page Blurred Backdrop (portaled outside header backdrop-root) */}
      {mobileOpen && typeof document !== 'undefined' && createPortal(
        <>
          <div
            onClick={closeMobileMenu}
            className={`mobile-nav-backdrop ${isClosing ? 'is-closing' : 'is-opening'}`}
            style={{
              position: 'fixed',
              top: '72px',
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(28, 6, 8, 0.58)',
              zIndex: 100000
            }}
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            className={`mobile-side-drawer ${isClosing ? 'is-closing' : 'is-opening'}`}
            style={{
              position: 'fixed',
              top: '72px',
              right: 0,
              width: '85vw',
              maxWidth: '340px',
              height: 'calc(100vh - 72px)',
              background: 'rgba(255, 255, 255, 0.98)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              borderLeft: '1px solid var(--border-subtle)',
              boxShadow: '-14px 0 38px rgba(45, 5, 6, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              padding: '24px 20px',
              gap: '14px',
              zIndex: 100001,
              transformOrigin: 'right center',
              willChange: 'transform, border-radius, opacity'
            }}
          >
            {navLinks.map((link) => {
              const active = isActive(link.path);
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  onClick={() => handleNavClick(link.path)}
                  className="mobile-drawer-link"
                  style={{
                    textDecoration: 'none',
                    color: active ? 'var(--maroon-primary)' : 'var(--text-primary)',
                    fontSize: '1.1rem',
                    fontWeight: active ? 700 : 600,
                    padding: '12px 16px',
                    borderRadius: '14px',
                    background: active ? 'rgba(127, 29, 29, 0.08)' : '#F9FAFB',
                    border: active ? '1px solid var(--border-subtle)' : '1px solid transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'background-color 0.2s ease, border-color 0.2s ease'
                  }}
                >
                  <span>{link.name}</span>
                  {active && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--maroon-primary)' }} />}
                </Link>
              );
            })}
          </div>
        </>,
        document.body
      )}

      {/* Header CSS Animations & Hover FX */}
      <style>{`
        .nav-shimmer-line {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 100%;
          height: 2px;
          background: linear-gradient(90deg, 
            transparent 0%, 
            rgba(255, 215, 0, 0.2) 20%, 
            rgba(255, 255, 255, 0.85) 50%, 
            rgba(255, 215, 0, 0.2) 80%, 
            transparent 100%
          );
          background-size: 200% 100%;
          animation: navShimmer 4s infinite linear;
          pointer-events: none;
        }

        @keyframes navShimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }

        .mobile-nav-backdrop.is-opening {
          animation: navBackdropIn 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .mobile-nav-backdrop.is-closing {
          animation: navBackdropOut 0.34s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
        .mobile-side-drawer.is-opening {
          animation: navDrawerMorphIn 0.46s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .mobile-side-drawer.is-closing {
          animation: navDrawerMorphOut 0.36s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
        .mobile-side-drawer.is-opening .mobile-drawer-link {
          animation: navLinkMorphIn 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .mobile-side-drawer.is-opening .mobile-drawer-link:nth-child(1) { animation-delay: 0.04s; }
        .mobile-side-drawer.is-opening .mobile-drawer-link:nth-child(2) { animation-delay: 0.09s; }
        .mobile-side-drawer.is-opening .mobile-drawer-link:nth-child(3) { animation-delay: 0.14s; }
        .mobile-side-drawer.is-opening .mobile-drawer-link:nth-child(4) { animation-delay: 0.19s; }
        .mobile-side-drawer.is-closing .mobile-drawer-link {
          animation: navLinkMorphOut 0.22s ease forwards;
        }

        @keyframes navBackdropIn {
          from {
            opacity: 0;
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
          }
          to {
            opacity: 1;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
          }
        }
        @keyframes navBackdropOut {
          from {
            opacity: 1;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
          }
          to {
            opacity: 0;
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
          }
        }
        @keyframes navDrawerMorphIn {
          0% {
            opacity: 0.72;
            transform: translate3d(104%, 0, 0) scale(0.95);
            border-radius: 38px 0 0 38px;
          }
          70% {
            opacity: 1;
            border-radius: 18px 0 0 18px;
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 0;
          }
        }
        @keyframes navDrawerMorphOut {
          0% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 0;
          }
          100% {
            opacity: 0.65;
            transform: translate3d(104%, 0, 0) scale(0.95);
            border-radius: 38px 0 0 38px;
          }
        }
        @keyframes navLinkMorphIn {
          from {
            opacity: 0;
            transform: translate3d(16px, 0, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        @keyframes navLinkMorphOut {
          from {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
          to {
            opacity: 0;
            transform: translate3d(12px, 0, 0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .mobile-nav-backdrop.is-opening,
          .mobile-nav-backdrop.is-closing,
          .mobile-side-drawer.is-opening,
          .mobile-side-drawer.is-closing,
          .mobile-side-drawer.is-opening .mobile-drawer-link,
          .mobile-side-drawer.is-closing .mobile-drawer-link {
            animation-duration: 0.01ms !important;
            animation-delay: 0ms !important;
          }
        }

        .mobile-toggle-btn {
          transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.25s ease, border-color 0.25s ease !important;
        }

        .mobile-toggle-btn:active {
          transform: scale(0.9) !important;
        }

        .nav-pill-item:hover {
          background: rgba(255, 255, 255, 0.16) !important;
          border-color: rgba(255, 255, 255, 0.25) !important;
          transform: translateY(-1px);
        }

        .brand-logo-link .watchlab-brand-lockup {
          transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .brand-logo-link:hover .watchlab-brand-lockup {
          transform: scale(1.04);
        }

        @media (min-width: 868px) {
          .desktop-nav { display: flex !important; }
          .mobile-toggle { display: none !important; }
        }
      `}</style>
    </header>
  );
}
