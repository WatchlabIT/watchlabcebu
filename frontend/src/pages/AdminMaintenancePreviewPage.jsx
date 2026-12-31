import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import MaintenanceScreen from '../components/MaintenanceScreen';
import { fetchSiteSettings, fetchAboutSettings } from '../utils/api';

export default function AdminMaintenancePreviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const draftMaintenance = location.state?.draftMaintenance || null;
  const draftAbout = location.state?.draftAbout || null;

  const [maintenance, setMaintenance] = useState(draftMaintenance);
  const [about, setAbout] = useState(draftAbout);
  const [loading, setLoading] = useState(!draftMaintenance);

  useEffect(() => {
    if (draftMaintenance) {
      setMaintenance(draftMaintenance);
      setAbout(draftAbout);
      setLoading(false);
      return;
    }

    let active = true;
    async function load() {
      try {
        const [siteRes, aboutRes] = await Promise.all([
          fetchSiteSettings({ force: true }).catch(() => null),
          fetchAboutSettings().catch(() => null)
        ]);
        if (!active) return;
        if (siteRes?.maintenance) setMaintenance(siteRes.maintenance);
        if (aboutRes?.about) setAbout(aboutRes.about);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [draftMaintenance, draftAbout]);

  const handleBack = () => {
    navigate('/admin/dashboard', { state: { initialTab: 'maintenance' } });
  };

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') handleBack();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, []);

  if (loading) {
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
          aria-label="Loading preview"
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

  return (
    <div style={{ position: 'relative' }}>
      <div
        style={{
          position: 'fixed',
          top: '16px',
          right: '16px',
          zIndex: 100002,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '8px 12px 8px 16px',
          borderRadius: '999px',
          background: 'rgba(20, 4, 5, 0.86)',
          border: '1px solid rgba(245, 208, 138, 0.45)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.4)',
          color: '#FDE68A',
          fontSize: '0.82rem',
          fontWeight: 700
        }}
      >
        <span>Admin preview</span>
        <button
          type="button"
          onClick={handleBack}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '6px 12px',
            borderRadius: '999px',
            border: 'none',
            background: '#FFFFFF',
            color: '#3B0709',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          <ArrowLeft size={14} aria-hidden="true" /> Back to Admin
        </button>
      </div>
      <MaintenanceScreen maintenance={maintenance} about={about} />
    </div>
  );
}
