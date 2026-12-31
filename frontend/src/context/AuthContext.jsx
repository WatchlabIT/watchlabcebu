import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  loginAdmin as apiLoginAdmin,
  logoutAdmin as apiLogoutAdmin,
  checkAdminSession,
  verifyPortalKey as apiVerifyPortalKey,
  checkPortalStatus as apiCheckPortalStatus
} from '../utils/api';

const AuthContext = createContext();

const SECRET_ENTRY_PATH = '/watchlab-portal-bea-cebu-access-x99';

function clearLegacyStoredTokens() {
  try {
    sessionStorage.removeItem('watchlab_token');
    localStorage.removeItem('watchlab_token');
  } catch {
    // Ignore storage access errors
  }
}

function getInitialPath() {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname.replace(/\/+$/, '') || '/';
}

export function AuthProvider({ children }) {
  const location = useLocation();
  const initialPath = getInitialPath();
  const [admin, setAdmin] = useState(null);
  const [justLoggedIn, setJustLoggedIn] = useState(false);
  const [enteredViaSecretLink, setEnteredViaSecretLink] = useState(false);
  const [loading, setLoading] = useState(() => initialPath.startsWith('/admin') || initialPath === '/portal' || initialPath === SECRET_ENTRY_PATH);
  const [portalUnlocked, setPortalUnlocked] = useState(false);
  const [portalChecking, setPortalChecking] = useState(() => initialPath === '/portal' || initialPath === SECRET_ENTRY_PATH);
  const sessionCheckedRef = useRef(false);
  const portalCheckedRef = useRef(false);
  const portalCheckInFlightRef = useRef(false);

  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const isPortalPage = normalizedPath === '/portal';
  const isAdminRoute = normalizedPath.startsWith('/admin');
  const isSecretEntry = normalizedPath === SECRET_ENTRY_PATH;

  useEffect(() => {
    clearLegacyStoredTokens();
  }, []);

  // Clear the secret-entry flag once the user navigates away from the secret link / portal page
  useEffect(() => {
    if (!isPortalPage && !isSecretEntry && enteredViaSecretLink) {
      setEnteredViaSecretLink(false);
    }
  }, [isPortalPage, isSecretEntry, enteredViaSecretLink]);

  // Only check auth/portal endpoints when visiting portal or admin routes —
  // keeps public storefront loads free of extra round trips and 401 console errors.
  useEffect(() => {
    if (isSecretEntry) return;
    if (!isPortalPage && !isAdminRoute) return;

    let active = true;

    async function syncAuthState() {
      const needSessionCheck = !sessionCheckedRef.current && !admin;
      const needPortalCheck = isPortalPage && !portalCheckedRef.current && !portalUnlocked && !portalCheckInFlightRef.current && !admin;

      if (!needSessionCheck && !needPortalCheck) {
        if (active) {
          if (!needSessionCheck && !sessionCheckedRef.current && admin) sessionCheckedRef.current = true;
          setLoading(false);
          if (!portalCheckInFlightRef.current) setPortalChecking(false);
        }
        return;
      }

      if (needSessionCheck) setLoading(true);
      if (needPortalCheck) setPortalChecking(true);

      try {
        const [sessionRes, unlocked] = await Promise.all([
          needSessionCheck ? checkAdminSession() : Promise.resolve(undefined),
          needPortalCheck ? apiCheckPortalStatus() : Promise.resolve(undefined)
        ]);

        if (!active) return;
        if (needSessionCheck) {
          sessionCheckedRef.current = true;
          setAdmin(sessionRes && sessionRes.admin ? sessionRes.admin : null);
        }
        if (needPortalCheck) {
          portalCheckedRef.current = true;
          setPortalUnlocked(unlocked === true);
        }
      } catch {
        if (!active) return;
        if (needSessionCheck) {
          sessionCheckedRef.current = true;
          setAdmin(null);
        }
        if (needPortalCheck) {
          portalCheckedRef.current = true;
          setPortalUnlocked(false);
        }
      } finally {
        if (active) {
          if (needSessionCheck) setLoading(false);
          if (needPortalCheck && !portalCheckInFlightRef.current) setPortalChecking(false);
        }
      }
    }

    syncAuthState();
    return () => { active = false; };
  }, [isPortalPage, isAdminRoute, isSecretEntry, admin, portalUnlocked]);

  const verifyAdminSession = useCallback(async () => {
    if (admin) return true;
    if (sessionCheckedRef.current) return false;
    try {
      const sessionRes = await checkAdminSession();
      sessionCheckedRef.current = true;
      const found = sessionRes && sessionRes.admin ? sessionRes.admin : null;
      setAdmin(found);
      return Boolean(found);
    } catch {
      sessionCheckedRef.current = true;
      setAdmin(null);
      return false;
    }
  }, [admin]);

  const unlockPortal = useCallback(async (key) => {
    portalCheckInFlightRef.current = true;
    portalCheckedRef.current = true;
    setPortalChecking(true);
    try {
      const ok = await apiVerifyPortalKey(key);
      setPortalUnlocked(ok);
      return ok;
    } catch {
      setPortalUnlocked(false);
      return false;
    } finally {
      portalCheckInFlightRef.current = false;
      setPortalChecking(false);
    }
  }, []);

  const markJustLoggedIn = useCallback(() => {
    setJustLoggedIn(true);
  }, []);

  const clearJustLoggedIn = useCallback(() => {
    setJustLoggedIn(false);
  }, []);

  const markSecretEntry = useCallback(() => {
    setEnteredViaSecretLink(true);
  }, []);

  const clearSecretEntry = useCallback(() => {
    setEnteredViaSecretLink(false);
  }, []);

  const login = async (email, password, turnstileToken = '') => {
    clearLegacyStoredTokens();
    const data = await apiLoginAdmin(email, password, turnstileToken);
    sessionCheckedRef.current = true;
    portalCheckedRef.current = false;
    setJustLoggedIn(true);
    setAdmin(data.admin);
    setPortalUnlocked(false);
    return data;
  };

  const logout = async () => {
    clearLegacyStoredTokens();
    await apiLogoutAdmin();
    sessionCheckedRef.current = true;
    portalCheckedRef.current = false;
    setJustLoggedIn(false);
    setEnteredViaSecretLink(false);
    setAdmin(null);
    setPortalUnlocked(false);
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        isAuthenticated: !!admin,
        justLoggedIn,
        markJustLoggedIn,
        clearJustLoggedIn,
        enteredViaSecretLink,
        markSecretEntry,
        clearSecretEntry,
        portalUnlocked,
        portalChecking,
        verifyAdminSession,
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
