import React from 'react';
import WatchLabBrand from './WatchLabBrand';
import MessengerIcon from './MessengerIcon';
import WhatsAppIcon from './WhatsAppIcon';
import { getMessengerUrl, getWhatsAppUrl } from '../utils/format';

export default function MaintenanceScreen({ maintenance, about }) {
  const title = maintenance?.title || "We'll Be Right Back";
  const message =
    maintenance?.message ||
    'We are currently updating our showroom and collection. Please check back shortly or message us directly for watch inquiries.';
  const etaText = typeof maintenance?.eta_text === 'string' ? maintenance.eta_text.trim() : '';
  const messengerUrl = getMessengerUrl('', 0, about);
  const whatsappUrl = getWhatsAppUrl('', 0, about);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at 50% 25%, #6B1417 0%, #3B0709 52%, #1A0304 100%)',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* Subtle ambient dial rings */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: '460px',
          height: '460px',
          borderRadius: '50%',
          border: '1px solid rgba(255, 255, 255, 0.06)',
          pointerEvents: 'none'
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: '620px',
          height: '620px',
          borderRadius: '50%',
          border: '1px dashed rgba(245, 208, 138, 0.12)',
          animation: 'dialSpinSlow 80s linear infinite',
          pointerEvents: 'none'
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: '520px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px'
        }}
      >
        <WatchLabBrand height={42} />

        {/* Minimalist timepiece service dial */}
        <div
          aria-hidden="true"
          style={{
            position: 'relative',
            width: '92px',
            height: '92px',
            borderRadius: '50%',
            border: '2px solid rgba(245, 208, 138, 0.32)',
            background: 'rgba(20, 4, 5, 0.45)',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: '6px'
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: '8px',
              borderRadius: '50%',
              border: '2px solid transparent',
              borderTopColor: '#F5D08A',
              borderRightColor: 'rgba(255, 255, 255, 0.5)',
              animation: 'dialSpinFast 2.6s linear infinite'
            }}
          />
          <div
            style={{
              position: 'absolute',
              width: '2px',
              height: '26px',
              bottom: '50%',
              background: '#FFFFFF',
              borderRadius: '2px',
              transformOrigin: 'bottom center',
              animation: 'maroonHandTick 12s linear infinite'
            }}
          />
          <div
            style={{
              position: 'absolute',
              width: '3px',
              height: '18px',
              bottom: '50%',
              background: '#F5D08A',
              borderRadius: '2px',
              transformOrigin: 'bottom center',
              animation: 'maroonHandTick 36s linear infinite'
            }}
          />
          <div
            style={{
              width: '9px',
              height: '9px',
              borderRadius: '50%',
              background: '#F5D08A',
              zIndex: 2
            }}
          />
        </div>

        <div
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '2.6px',
            textTransform: 'uppercase',
            color: '#F5D08A'
          }}
        >
          Maintenance Mode
        </div>

        <h1
          className="font-serif"
          style={{
            fontSize: 'clamp(2rem, 5vw, 2.75rem)',
            fontWeight: 800,
            lineHeight: 1.15,
            margin: 0,
            color: '#FFFFFF'
          }}
        >
          {title}
        </h1>

        <p
          style={{
            fontSize: '1rem',
            lineHeight: 1.65,
            color: 'rgba(255, 255, 255, 0.84)',
            margin: 0,
            whiteSpace: 'pre-line'
          }}
        >
          {message}
        </p>

        {etaText && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '6px 16px',
              borderRadius: '999px',
              background: 'rgba(245, 208, 138, 0.14)',
              border: '1px solid rgba(245, 208, 138, 0.35)',
              color: '#FDE68A',
              fontSize: '0.84rem',
              fontWeight: 700
            }}
          >
            {etaText}
          </div>
        )}

        {(messengerUrl || whatsappUrl) && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '12px',
              marginTop: '10px'
            }}
          >
            {messengerUrl && (
              <a
                href={messengerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{
                  padding: '12px 22px',
                  background: 'linear-gradient(135deg, #0084FF 0%, #00C6FF 100%)',
                  color: '#FFFFFF',
                  fontSize: '0.92rem'
                }}
              >
                <MessengerIcon size={18} /> Chat on Messenger
              </a>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-whatsapp"
                style={{
                  padding: '12px 22px',
                  fontSize: '0.92rem'
                }}
              >
                <WhatsAppIcon size={18} /> WhatsApp Us
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
