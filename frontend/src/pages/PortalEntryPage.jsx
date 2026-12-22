import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Immediately strips the fixed secret entry path from the browser URL bar & Back history,
// replacing it with /portal, then verifies access server-side to issue the HttpOnly portal cookie.
export default function PortalEntryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { unlockPortal, isAuthenticated, markSecretEntry } = useAuth();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const entryKey = location.pathname.replace(/^\/+|\/+$/g, '');

    // Mark that this visit came from the secret link so logged-in admins also see the
    // "Login successful" window followed by the left-to-right sidebar morph animation.
    markSecretEntry();

    // Replace URL immediately so the secret path never stays visible in the address bar or Back history
    navigate('/portal', { replace: true });

    // Skip server portal-key cookie request if already authenticated in memory; on fresh load
    // isAuthenticated is still false until /api/auth/me resolves, so verify in parallel.
    if (!isAuthenticated && entryKey) {
      unlockPortal(entryKey);
    }
  }, [location.pathname, isAuthenticated, navigate, unlockPortal, markSecretEntry]);

  return null;
}
