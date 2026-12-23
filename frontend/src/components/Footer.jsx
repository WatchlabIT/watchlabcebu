import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageSquare, Instagram, Facebook, ShieldCheck, MapPin, ExternalLink, Mail } from 'lucide-react';
import { fetchAboutSettings } from '../utils/api';
import { getWhatsAppUrl, isSafeExternalUrl } from '../utils/format';
import WatchLabLogo from './WatchLabLogo';

export default function Footer() {
  const [about, setAbout] = useState(null);

  useEffect(() => {
    let active = true;
    fetchAboutSettings()
      .then((res) => {
        if (active && res && res.about) setAbout(res.about);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const locationText = about && about.location_title !== undefined
    ? about.location_title
    : 'Cebu City, Philippines';
  const phoneText = about && about.phone !== undefined ? about.phone : '0943 665 2681';
  const whatsappUrl = getWhatsAppUrl('', 0, about);
  const whatsappDigits = about && about.whatsapp_number !== undefined
    ? String(about.whatsapp_number || '').replace(/\D/g, '')
    : '639436652681';
  const emailText = about && about.contact_email ? about.contact_email.trim() : '';
  const igUrl = about && about.instagram_url !== undefined ? about.instagram_url : 'https://www.instagram.com/watchlab_cebu/';
  const ttUrl = about && about.tiktok_url !== undefined ? about.tiktok_url : 'https://www.tiktok.com/@watchlab_cebu';
  const fbUrl = about && about.facebook_url !== undefined ? about.facebook_url : 'https://www.facebook.com/p/Watch-Lab-Cebu-61571550718463/';
  return (
    <footer style={{
      background: '#FFFFFF',
      borderTop: '2px solid var(--maroon-primary)',
      paddingTop: '64px',
      paddingBottom: '32px',
      marginTop: '80px',
      color: 'var(--text-secondary)',
      boxShadow: '0 -10px 30px rgba(127, 29, 29, 0.04)'
    }}>
      <div className="container">
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: '40px',
          marginBottom: '48px'
        }}>
          {/* Column 1: Brand & Philosophy */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <WatchLabLogo size={40} />
              <span className="font-serif gradient-text" style={{ fontSize: '1.3rem', fontWeight: 700 }}>
                WATCH LAB CEBU
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--maroon-primary)', fontWeight: 600 }}>
              <ShieldCheck size={16} /> Certified Authenticity Guarantee
            </div>
          </div>

          {/* Column 2: Navigation Links */}
          <div>
            <h4 style={{ color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Navigation
            </h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.9rem' }}>
              <li>
                <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none', transition: 'color 0.2s' }}>
                  Home Page
                </Link>
              </li>
              <li>
                <Link to="/collection" style={{ color: 'var(--text-secondary)', textDecoration: 'none', transition: 'color 0.2s' }}>
                  Watch Collection
                </Link>
              </li>
              <li>
                <Link to="/about" style={{ color: 'var(--text-secondary)', textDecoration: 'none', transition: 'color 0.2s' }}>
                  About Watch Lab Cebu
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Contact Details */}
          <div>
            <h4 style={{ color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Contact & Location
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.9rem' }}>
              {locationText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <MapPin size={18} color="var(--maroon-primary)" />
                  <span>{locationText}</span>
                </div>
              )}
              {phoneText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Phone size={18} color="var(--maroon-primary)" />
                  <span>{phoneText}</span>
                </div>
              )}
              {emailText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Mail size={18} color="var(--maroon-primary)" />
                  <a href={`mailto:${emailText}`} style={{ color: 'var(--maroon-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    {emailText}
                  </a>
                </div>
              )}
              {whatsappUrl && whatsappDigits && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <MessageSquare size={18} color="var(--maroon-primary)" />
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--maroon-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    WhatsApp (+{whatsappDigits})
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Column 4: Social Media Presence */}
          <div>
            <h4 style={{ color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Connect With Us
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {isSafeExternalUrl(igUrl) && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '10px 16px', fontSize: '0.85rem' }}
                >
                  <Instagram size={18} color="#E4405F" /> Instagram <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.5 }} />
                </a>
              )}
              {isSafeExternalUrl(ttUrl) && (
                <a
                  href={ttUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '10px 16px', fontSize: '0.85rem' }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#EE1D52' }}>
                    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 11-5.2-1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V5.9a6.34 6.34 0 00-1-.08 6.34 6.34 0 106.34 6.34V9.05a8.28 8.28 0 005.15 1.78V7.37a4.85 4.85 0 01-1.26-.68z" />
                  </svg>
                  TikTok <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.5 }} />
                </a>
              )}
              {isSafeExternalUrl(fbUrl) && (
                <a
                  href={fbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '10px 16px', fontSize: '0.85rem' }}
                >
                  <Facebook size={18} color="#1877F2" /> Facebook <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.5 }} />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: '1px', background: 'var(--border-glass)', margin: '32px 0' }} />

        {/* Bottom copyright */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          fontSize: '0.85rem',
          color: 'var(--text-muted)'
        }}>
          <div>
            © 2025 Watch Lab Cebu. All Rights Reserved.
          </div>
          <div style={{ display: 'flex', gap: '16px' }}>
            <span>Certified Watch Dealer</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
