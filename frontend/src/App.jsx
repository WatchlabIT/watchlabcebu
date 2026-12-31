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
  const { isAuthenticated } = useAuth();
  const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
  const hidePublicChrome =
    cleanPath === '/admin/dashboard' ||
    cleanPath === '/portal' ||
    cleanPath === '/watchlab-portal-bea-cebu-access-x99';

  const [siteSettings, setSiteSettings] = useState(null);
  const [aboutSettings, setAboutSettings] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadSiteControls() {
      try {
        const [siteRes, aboutRes] = await Promise.all([
          fetchSiteSettings({ force: true }).catch(() => null),
          fetchAboutSettings().catch(() => null)
        ]);
        if (!active) return;
        if (siteRes) setSiteSettings(siteRes);
        if (aboutRes && aboutRes.about) setAboutSettings(aboutRes.about);
      } catch {
        // Ignore transient site-settings fetch failures
      }
    }
    loadSiteControls();
    return () => { active = false; };
  }, [cleanPath]);

  const maintenanceActive = Boolean(siteSettings?.maintenance?.enabled);
  const showMaintenancePage = !hidePublicChrome && maintenanceActive && !isAuthenticated;
  const showLaunchExperience =
    !hidePublicChrome &&
    !showMaintenancePage &&
    !isAuthenticated &&
    Boolean(siteSettings?.launch?.enabled);

  if (showMaintenancePage) {
    return <MaintenanceScreen maintenance={siteSettings.maintenance} about={aboutSettings} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <ScrollToTop />
      {showLaunchExperience && (
        <LaunchExperience
          launch={siteSettings.launch}
          serverTime={siteSettings.server_time}
        />
      )}
      {!hidePublicChrome && maintenanceActive && isAuthenticated && (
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
          Maintenance mode is ON — only signed-in admins can browse the site right now.{' '}
          <Link to="/admin/dashboard" style={{ color: '#92400E', textDecoration: 'underline' }}>
            Manage in Admin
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
