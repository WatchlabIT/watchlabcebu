import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import FloatingAiAgent from './components/FloatingAiAgent';
import AnnouncementBanner from './components/AnnouncementBanner';
import MaintenanceScreen from './components/MaintenanceScreen';
import LaunchExperience from './components/LaunchExperience';
import { fetchSiteSettings, fetchAboutSettings } from './utils/api';

import HomePage from './pages/HomePage';
import CollectionPage from './pages/CollectionPage';
import WatchDetailPage from './pages/WatchDetailPage';
import TransactionsPage from './pages/TransactionsPage';
import AboutPage from './pages/AboutPage';
import AdminLoginPage from './pages/AdminLoginPage';
import PortalEntryPage from './pages/PortalEntryPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminWatchFormPage from './pages/AdminWatchFormPage';
import AdminMaintenancePreviewPage from './pages/AdminMaintenancePreviewPage';

// Always start every route at the top of the page (unless navigating to a #hash anchor)
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  React.useLayoutEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

// Protected Route Guard for Admin pages
function ProtectedAdminRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
        <div className="spin" style={{ width: '36px', height: '36px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--maroon-primary)', borderRadius: '50%' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 600 }}>Loading Session...</div>
      </div>
    );
  }
  // Redirect unauthenticated attempts to Home page so admin portal URL remains private
  if (!isAuthenticated) return <Navigate to="/" replace />;
  return children;
}

function AppLayout() {
  const location = useLocation();
  const { isAuthenticated, verifyAdminSession } = useAuth();
  const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
  const hidePublicChrome =
    cleanPath === '/admin/dashboard' ||
    cleanPath === '/admin/preview-maintenance' ||
    cleanPath === '/portal' ||
    cleanPath === '/watchlab-portal-bea-cebu-access-x99';

  const [siteSettings, setSiteSettings] = useState(null);
  const [siteLoaded, setSiteLoaded] = useState(false);
  const [aboutSettings, setAboutSettings] = useState(null);
  const [launchUnlocked, setLaunchUnlocked] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSiteControls() {
      try {
        const [siteRes, aboutRes] = await Promise.all([
          fetchSiteSettings({ force: true }).catch(() => null),
          fetchAboutSettings().catch(() => null)
        ]);
        if (!active) return;
        if (siteRes) {
          setSiteSettings(siteRes);
          // If maintenance mode or pre-launch strict lock is active on a public route,
          // verify whether the visitor holds a valid admin cookie so admins ALWAYS bypass.
          const isGateOn =
            Boolean(siteRes?.maintenance?.enabled) ||
            (Boolean(siteRes?.launch?.enabled) &&
              (siteRes?.launch?.mode || 'strict_lock') === 'strict_lock' &&
              Date.parse(siteRes?.server_time || new Date().toISOString()) <
                Date.parse(siteRes?.launch?.launch_at || '2027-01-03T00:00:00+08:00'));
          if (!hidePublicChrome && isGateOn && !isAuthenticated) {
            await verifyAdminSession();
          }
        }
        if (aboutRes && aboutRes.about) setAboutSettings(aboutRes.about);
      } catch {
        // Ignore transient site-settings fetch failures
      } finally {
        if (active) setSiteLoaded(true);
      }
    }
    loadSiteControls();
    return () => { active = false; };
  }, [cleanPath, hidePublicChrome, isAuthenticated, verifyAdminSession]);

  const maintenanceActive = Boolean(siteSettings?.maintenance?.enabled);
  const showMaintenancePage = !hidePublicChrome && maintenanceActive && !isAuthenticated;

  const launchConfig = siteSettings?.launch;
  const launchTargetMs = Date.parse(launchConfig?.launch_at || '2027-01-03T00:00:00+08:00');
  const serverNowMs = siteSettings?.server_time ? Date.parse(siteSettings.server_time) : Date.now();
  const isBeforeLaunch = Number.isFinite(launchTargetMs) && Number.isFinite(serverNowMs) && serverNowMs < launchTargetMs;
  const strictLaunchLocked =
    !hidePublicChrome &&
    !showMaintenancePage &&
    !isAuthenticated &&
    Boolean(launchConfig?.enabled) &&
    (launchConfig?.mode || 'strict_lock') === 'strict_lock' &&
    isBeforeLaunch &&
    !launchUnlocked;

  const showLaunchExperience =
    !hidePublicChrome &&
    !showMaintenancePage &&
    !isAuthenticated &&
    Boolean(launchConfig?.enabled);

  // Wait briefly on public pages before first site-settings response so storefront never flashes before the launch lock
  if (!hidePublicChrome && !isAuthenticated && !siteLoaded) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'radial-gradient(circle at 50% 34%, #6D1216 0%, #3B0709 50%, #160203 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <div
          className="spin"
          aria-label="Loading"
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            border: '2px solid rgba(245, 208, 138, 0.25)',
            borderTopColor: '#FDE68A'
          }}
        />
      </div>
    );
  }

  if (showMaintenancePage) {
    return <MaintenanceScreen maintenance={siteSettings.maintenance} about={aboutSettings} />;
  }

  // Hard lock: do not mount the storefront DOM underneath during strict pre-launch countdown
  if (strictLaunchLocked) {
    return (
      <LaunchExperience
        launch={launchConfig}
        serverTime={siteSettings.server_time}
        onUnlock={() => setLaunchUnlocked(true)}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <ScrollToTop />
      {showLaunchExperience && (
        <LaunchExperience
          launch={launchConfig}
          serverTime={siteSettings.server_time}
          onUnlock={() => setLaunchUnlocked(true)}
        />
      )}
      {!hidePublicChrome && isAuthenticated && (maintenanceActive || (launchConfig?.enabled && (launchConfig?.mode || 'strict_lock') === 'strict_lock' && isBeforeLaunch)) && (
        <div
          style={{
            background: '#FEF3C7',
            borderBottom: '1px solid #F59E0B',
            color: '#78350F',
            fontSize: '0.82rem',
            fontWeight: 700,
            textAlign: 'center',
            padding: '7px 16px'
          }}
        >
          {maintenanceActive
            ? 'Maintenance mode is ON — only signed-in admins can browse the site right now. '
            : 'Pre-launch lock is ON — visitors see the countdown until launch. '}
          <Link
            to="/admin/dashboard"
            state={{ initialTab: maintenanceActive ? 'maintenance' : 'launch' }}
            style={{ color: '#92400E', textDecoration: 'underline' }}
          >
            Back to Admin
          </Link>
        </div>
      )}
      {!hidePublicChrome && <AnnouncementBanner announcement={siteSettings?.announcement} />}
      {!hidePublicChrome && <Navbar />}

      <main style={{ flexGrow: 1 }}>
        <Routes>
          {/* Customer Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/collection" element={<CollectionPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/watch/:id" element={<WatchDetailPage />} />
          <Route path="/about" element={<AboutPage />} />

          {/* Fixed secret entry link (immediately stripped to /portal in URL bar) */}
          <Route path="/watchlab-portal-bea-cebu-access-x99" element={<PortalEntryPage />} />
          <Route path="/portal" element={<AdminLoginPage />} />

          {/* Block generic /admin, /admin/login, /admin-login (redirects to Home Page) */}
          <Route path="/admin/login" element={<Navigate to="/" replace />} />
          <Route path="/admin" element={<Navigate to="/" replace />} />
          <Route path="/admin-login" element={<Navigate to="/" replace />} />

          {/* Protected Admin Dashboard & Management Routes */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedAdminRoute>
                <AdminDashboardPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/preview-maintenance"
            element={
              <ProtectedAdminRoute>
                <AdminMaintenancePreviewPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/watches/add"
            element={
              <ProtectedAdminRoute>
                <AdminWatchFormPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/watches/new"
            element={
              <ProtectedAdminRoute>
                <AdminWatchFormPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/watches/edit/:id"
            element={
              <ProtectedAdminRoute>
                <AdminWatchFormPage />
              </ProtectedAdminRoute>
            }
          />

          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {!hidePublicChrome && <Footer />}
      {!hidePublicChrome && <FloatingAiAgent />}
    </div>
  );
}

export default function App() {
  React.useEffect(() => {
    const handleContextMenu = (e) => {
      if (e.target.tagName === 'IMG' || e.target.closest('.protected-image-container') || e.target.closest('img')) {
        e.preventDefault();
        return false;
      }
    };

    const handleDragStart = (e) => {
      if (e.target.tagName === 'IMG' || e.target.closest('.protected-image-container')) {
        e.preventDefault();
        return false;
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, []);

  return (
    <AuthProvider>
      <AppLayout />
    </AuthProvider>
  );
}
