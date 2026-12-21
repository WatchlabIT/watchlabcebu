import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Immediately strips the fixed secret entry path from the browser URL bar & Back history,
// replacing it with /portal, then verifies access server-side to issue the HttpOnly portal cookie.
export default function PortalEntryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { unlockPortal, isAuthenticated } = useAuth();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (isAuthenticated) {
      navigate('/admin/dashboard', { replace: true });
      return;
    }

    const entryKey = location.pathname.replace(/^\/+|\/+$/g, '');

    // Replace URL immediately so the secret path never stays visible in the address bar or Back history
    navigate('/portal', { replace: true });

    if (entryKey) {
      unlockPortal(entryKey);
    }
  }, [location.pathname, isAuthenticated, navigate, unlockPortal]);

  return null;
}
