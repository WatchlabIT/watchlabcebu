import React from 'react';

// Renders the exact transparent Watch Lab Cebu logo & wordmark asset
// in the storefront Navbar and Footer.
export default function WatchLabBrand({ height = 40 }) {
  return (
    <img
      src="/watchlab-wordmark.png"
      alt="Watch Lab Cebu"
      className="watchlab-brand-lockup"
      style={{
        height: `${height}px`,
        width: 'auto',
        maxWidth: '62vw',
        objectFit: 'contain',
        display: 'block'
      }}
    />
  );
}
