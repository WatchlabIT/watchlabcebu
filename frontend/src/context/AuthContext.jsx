import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  loginAdmin as apiLoginAdmin,
  logoutAdmin as apiLogoutAdmin,
  checkAdminSession,
  verifyPortalKey as apiVerifyPortalKey,
  checkPortalStatus as apiCheckPortalStatus
} from '../utils/api';

const AuthContext = createContext();

function clearLegacyStoredTokens() {
  try {
    sessionStorage.removeItem('watchlab_token');
    localStorage.removeItem('watchlab_token');
  } catch {
    // Ignore storage access errors
  }
}

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [portalUnlocked, setPortalUnlocked] = useState(false);
  const [portalChecking, setPortalChecking] = useState(true);

  useEffect(() => {
    let active = true;
    clearLegacyStoredTokens();

    const enteringViaSecret =
      typeof window !== 'undefined' &&
      window.location.pathname.replace(/\/+$/, '') === '/watchlab-portal-bea-cebu-access-x99';

    async function initAuth() {
      try {
        const res = await checkAdminSession();
        if (active) {
          setAdmin(res && res.admin ? res.admin : null);
        }
        if (!enteringViaSecret) {
          const unlocked = await apiCheckPortalStatus();
          if (active) setPortalUnlocked(unlocked);
        }
      } catch {
        if (active) {
          setAdmin(null);
          if (!enteringViaSecret) setPortalUnlocked(false);
        }
      } finally {
        if (active) {
          setLoading(false);
          if (!enteringViaSecret) setPortalChecking(false);
        }
      }
    }
    initAuth();
    return () => { active = false; };
  }, []);

  const unlockPortal = useCallback(async (key) => {
    setPortalChecking(true);
    try {
      const ok = await apiVerifyPortalKey(key);
      setPortalUnlocked(ok);
      return ok;
    } catch {
      setPortalUnlocked(false);
      return false;
    } finally {
      setPortalChecking(false);
    }
  }, []);

  const login = async (email, password, turnstileToken = '') => {
    clearLegacyStoredTokens();
    const data = await apiLoginAdmin(email, password, turnstileToken);
    setAdmin(data.admin);
    setPortalUnlocked(false);
    return data;
  };

  const logout = async () => {
    clearLegacyStoredTokens();
    await apiLogoutAdmin();
    setAdmin(null);
    setPortalUnlocked(false);
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        isAuthenticated: !!admin,
        portalUnlocked,
        portalChecking,
        unlockPortal,
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
