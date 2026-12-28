import React from 'react';

// Official Facebook Messenger bubble + lightning bolt mark
export default function MessengerIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={color}
      aria-hidden="true"
      style={{ display: 'inline-block', flexShrink: 0 }}
    >
      <path d="M12 2C6.477 2 2 6.145 2 11.243c0 2.912 1.447 5.512 3.713 7.21V22l3.405-1.869c.909.252 1.871.388 2.882.388 5.523 0 10-4.145 10-9.276C22 6.145 17.523 2 12 2zm1.003 12.44-2.558-2.73-4.991 2.73 5.49-5.828 2.621 2.73 4.928-2.73-5.49 5.828z" />
    </svg>
  );
}
