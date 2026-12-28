import React from 'react';

// Matches the white glowing WL emblem + stacked wide WATCH LAB / CEBU wordmark
// (no circular disc), used identically in the storefront Navbar and Footer.
export default function WatchLabBrand({ markHeight = 36, fontSize = '0.96rem', gap = 12 }) {
  const markWidth = Math.round(markHeight * 1.26);

  return (
    <span
      className="watchlab-brand-lockup"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: `${gap}px`,
        color: '#FFFFFF',
        userSelect: 'none'
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="98 106 326 260"
        width={markWidth}
        height={markHeight}
        aria-hidden="true"
        style={{
          display: 'block',
          flexShrink: 0,
          filter: 'drop-shadow(0 0 6px rgba(255, 255, 255, 0.65))'
        }}
      >
        <g fill="#FFFFFF">
          <path d="M 108 240 L 175 210 L 206 270 L 206 330 L 175 305 L 140 255 Z" />
          <path d="M 206 240 L 246 265 L 246 320 L 206 295 Z" />
          <path d="M 246 114 L 282 114 L 282 322 L 414 322 L 392 358 L 246 358 Z" />
        </g>
      </svg>

      <span
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: "'Unbounded', 'Outfit', sans-serif",
          fontWeight: 800,
          fontSize,
          lineHeight: 1.06,
          letterSpacing: '0.03em',
          textTransform: 'uppercase',
          color: '#FFFFFF',
          textShadow: '0 0 10px rgba(255, 255, 255, 0.25), 0 2px 8px rgba(0, 0, 0, 0.35)',
          whiteSpace: 'nowrap'
        }}
      >
        <span>Watch Lab</span>
        <span>Cebu</span>
      </span>
    </span>
  );
}
