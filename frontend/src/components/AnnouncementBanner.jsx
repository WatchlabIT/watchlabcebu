import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Megaphone, ArrowRight } from 'lucide-react';
import { isSafeExternalUrl } from '../utils/format';

const STYLE_MAP = {
  maroon: {
    background: 'linear-gradient(90deg, #4A0909 0%, #7F1D1D 50%, #4A0909 100%)',
    color: '#FFFFFF',
    borderBottom: '1px solid rgba(255, 255, 255, 0.16)',
    linkBg: 'rgba(255, 255, 255, 0.16)',
    linkColor: '#FFFFFF'
  },
  gold: {
    background: 'linear-gradient(90deg, #92400E 0%, #D97706 50%, #92400E 100%)',
    color: '#FFFFFF',
    borderBottom: '1px solid rgba(254, 243, 199, 0.3)',
    linkBg: 'rgba(255, 255, 255, 0.18)',
    linkColor: '#FFFFFF'
  },
  dark: {
    background: 'linear-gradient(90deg, #111111 0%, #261B1C 50%, #111111 100%)',
    color: '#FFFFFF',
    borderBottom: '1px solid rgba(245, 208, 138, 0.28)',
    linkBg: 'rgba(245, 208, 138, 0.18)',
    linkColor: '#FDE68A'
  }
};

export default function AnnouncementBanner({ announcement }) {
  const [dismissedMsg, setDismissedMsg] = useState(() => {
    try {
      return sessionStorage.getItem('wl_dismissed_announcement') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (!announcement?.enabled) return;
    try {
      setDismissedMsg(sessionStorage.getItem('wl_dismissed_announcement') || '');
    } catch {
      // Ignore storage errors
    }
  }, [announcement?.enabled, announcement?.message]);

  const message = typeof announcement?.message === 'string' ? announcement.message.trim() : '';
  if (!announcement?.enabled || !message || dismissedMsg === message) return null;

  const theme = STYLE_MAP[announcement.style] || STYLE_MAP.maroon;
  const rawLink = typeof announcement.link_url === 'string' ? announcement.link_url.trim() : '';
  const isInternal = rawLink.startsWith('/') && !rawLink.startsWith('//');
  const isExternal = isSafeExternalUrl(rawLink);
  const linkLabel = (announcement.link_label || '').trim() || 'Learn more';

  const handleDismiss = () => {
    setDismissedMsg(message);
    try {
      sessionStorage.setItem('wl_dismissed_announcement', message);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label="Store announcement"
      style={{
        position: 'relative',
        zIndex: 1002,
        background: theme.background,
        color: theme.color,
        borderBottom: theme.borderBottom,
        fontSize: '0.84rem',
        fontWeight: 600,
        lineHeight: 1.4
      }}
    >
      <div
        className="container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          paddingTop: '9px',
          paddingBottom: '9px',
          paddingRight: '40px',
          flexWrap: 'wrap',
          textAlign: 'center',
          position: 'relative'
        }}
      >
        <Megaphone size={14} aria-hidden="true" style={{ flexShrink: 0, opacity: 0.92 }} />
        <span>{message}</span>

        {(isInternal || isExternal) && (
          isInternal ? (
            <Link
              to={rawLink}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 10px',
                borderRadius: '999px',
                background: theme.linkBg,
                color: theme.linkColor,
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.78rem',
                whiteSpace: 'nowrap'
              }}
            >
              {linkLabel} <ArrowRight size={12} aria-hidden="true" />
            </Link>
          ) : (
            <a
              href={rawLink}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 10px',
                borderRadius: '999px',
                background: theme.linkBg,
                color: theme.linkColor,
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.78rem',
                whiteSpace: 'nowrap'
              }}
            >
              {linkLabel} <ArrowRight size={12} aria-hidden="true" />
            </a>
          )
        )}

        <button
          type="button"
          aria-label="Dismiss announcement"
          onClick={handleDismiss}
          style={{
            position: 'absolute',
            right: '12px',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            color: theme.color,
            opacity: 0.78,
            cursor: 'pointer',
            width: '28px',
            height: '28px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%'
          }}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
