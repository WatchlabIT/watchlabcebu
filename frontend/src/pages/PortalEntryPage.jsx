import React, { useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Immediately strips the secret key from the browser URL bar & history,
// then asks the backend to verify it and set a short-lived HttpOnly portal cookie.
export default function PortalEntryPage() {
  const { key } = useParams();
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

    // Replace URL immediately so the secret key never stays visible in the address bar or Back history
    navigate('/portal', { replace: true });

    if (key) {
      unlockPortal(key);
    }
  }, [key, isAuthenticated, navigate, unlockPortal]);

  return null;
}
