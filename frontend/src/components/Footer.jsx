import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageSquare, Instagram, Facebook, ShieldCheck, MapPin, ExternalLink, Mail } from 'lucide-react';
import { fetchAboutSettings } from '../utils/api';
import { getWhatsAppUrl, isSafeExternalUrl } from '../utils/format';
import WatchLabBrand from './WatchLabBrand';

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
    <footer className="site-footer" style={{
      background: 'linear-gradient(135deg, rgba(74, 9, 9, 0.96) 0%, rgba(120, 16, 16, 0.94) 50%, rgba(55, 6, 6, 0.98) 100%)',
      borderTop: '1px solid rgba(255, 255, 255, 0.14)',
      paddingTop: '64px',
      paddingBottom: '32px',
      marginTop: '80px',
      color: 'rgba(255, 255, 255, 0.86)',
      boxShadow: '0 -10px 32px rgba(40, 5, 5, 0.28)'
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
            <Link to="/" aria-label="Watch Lab Cebu Home" style={{ textDecoration: 'none', display: 'inline-flex', marginBottom: '18px' }}>
              <WatchLabBrand markHeight={38} fontSize="1rem" gap={12} />
            </Link>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', color: 'rgba(255, 255, 255, 0.88)', fontWeight: 600 }}>
              <ShieldCheck size={16} color="#FFFFFF" /> Certified Authenticity Guarantee
            </div>
          </div>

          {/* Column 2: Navigation Links */}
          <div>
            <h4 style={{ color: '#FFFFFF', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Navigation
            </h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.9rem' }}>
              <li>
                <Link to="/" className="footer-link">
                  Home Page
                </Link>
              </li>
              <li>
                <Link to="/collection" className="footer-link">
                  Watch Collection
                </Link>
              </li>
              <li>
                <Link to="/about" className="footer-link">
                  About Watch Lab Cebu
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Contact Details */}
          <div>
            <h4 style={{ color: '#FFFFFF', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Contact & Location
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.9rem', color: 'rgba(255, 255, 255, 0.86)' }}>
              {locationText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <MapPin size={18} color="#FFFFFF" />
                  <span>{locationText}</span>
                </div>
              )}
              {phoneText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Phone size={18} color="#FFFFFF" />
                  <span>{phoneText}</span>
                </div>
              )}
              {emailText && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Mail size={18} color="#FFFFFF" />
                  <a href={`mailto:${emailText}`} className="footer-link" style={{ color: '#FFFFFF', fontWeight: 600 }}>
                    {emailText}
                  </a>
                </div>
              )}
              {whatsappUrl && whatsappDigits && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <MessageSquare size={18} color="#FFFFFF" />
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="footer-link" style={{ color: '#FFFFFF', fontWeight: 600 }}>
                    WhatsApp (+{whatsappDigits})
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Column 4: Social Media Presence */}
          <div>
            <h4 style={{ color: '#FFFFFF', fontSize: '1rem', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.5px' }}>
              Connect With Us
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {isSafeExternalUrl(igUrl) && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn footer-social-btn"
                >
                  <Instagram size={18} color="#FFFFFF" /> Instagram <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.7 }} />
                </a>
              )}
              {isSafeExternalUrl(ttUrl) && (
                <a
                  href={ttUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn footer-social-btn"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#FFFFFF' }}>
                    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 11-5.2-1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V5.9a6.34 6.34 0 00-1-.08 6.34 6.34 0 106.34 6.34V9.05a8.28 8.28 0 005.15 1.78V7.37a4.85 4.85 0 01-1.26-.68z" />
                  </svg>
                  TikTok <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.7 }} />
                </a>
              )}
              {isSafeExternalUrl(fbUrl) && (
                <a
                  href={fbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn footer-social-btn"
                >
                  <Facebook size={18} color="#FFFFFF" /> Facebook <ExternalLink size={14} style={{ marginLeft: 'auto', opacity: 0.7 }} />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: '1px', background: 'rgba(255, 255, 255, 0.16)', margin: '32px 0' }} />

        {/* Bottom copyright */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          fontSize: '0.85rem',
          color: 'rgba(255, 255, 255, 0.72)'
        }}>
          <div>
            © 2025 Watch Lab Cebu. All Rights Reserved.
          </div>
          <div style={{ display: 'flex', gap: '16px' }}>
            <span>Certified Watch Dealer</span>
          </div>
        </div>
      </div>

      <style>{`
        .footer-link {
          color: rgba(255, 255, 255, 0.82);
          text-decoration: none;
          transition: color 0.2s ease, opacity 0.2s ease;
        }
        .footer-link:hover {
          color: #FFFFFF;
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .footer-social-btn {
          justify-content: flex-start;
          padding: 10px 16px;
          font-size: 0.85rem;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.24);
          color: #FFFFFF;
        }
        .footer-social-btn:hover {
          background: rgba(255, 255, 255, 0.2);
          border-color: rgba(255, 255, 255, 0.45);
          color: #FFFFFF;
        }
      `}</style>
    </footer>
  );
}
