import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, MapPin } from 'lucide-react';
import ProtectedImage from './ProtectedImage';
import MessengerIcon from './MessengerIcon';
import { getImageUrl, getMessengerUrl, formatTxCategory } from '../utils/format';

export default function TransactionModal({ transaction, about, onClose }) {
  const [isClosing, setIsClosing] = useState(false);
  const [imgMeta, setImgMeta] = useState(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    setIsClosing(false);
    setImgMeta(null);
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [transaction]);

  const handleClose = () => {
    if (!transaction || isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      setIsClosing(false);
      setImgMeta(null);
      closeTimerRef.current = null;
      if (onClose) onClose();
    }, 280);
  };

  useEffect(() => {
    if (!transaction) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [transaction, isClosing]);

  if (!transaction || typeof document === 'undefined') return null;

  const modalImgSrc = getImageUrl(transaction.image_url || transaction.image);
  const activeRatio = imgMeta && imgMeta.src === modalImgSrc ? imgMeta.ratio : null;
  const modalWidth = activeRatio
    ? `max(min(300px, calc(100vw - 32px)), min(calc(100vw - 32px), 920px, calc(68vh * ${activeRatio})))`
    : 'min(430px, calc(100vw - 32px))';
  const categoryLabel = formatTxCategory(transaction);
  const messengerUrl = getMessengerUrl('', 0, about);

  return createPortal(
    <>
      <div
        onClick={handleClose}
        className={`tx-modal-backdrop ${isClosing ? 'is-closing' : 'is-opening'}`}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(24, 5, 6, 0.62)',
          zIndex: 100000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-modal-title"
          onClick={(e) => e.stopPropagation()}
          className={`tx-modal-dialog ${isClosing ? 'is-closing' : 'is-opening'}`}
          style={{
            width: modalWidth,
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: '94vh',
            background: '#FFFFFF',
            borderRadius: '22px',
            overflowX: 'hidden',
            overflowY: 'auto',
            position: 'relative',
            boxShadow: '0 28px 70px rgba(24, 5, 6, 0.45)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <button
            type="button"
            aria-label="Close transaction details"
            onClick={handleClose}
            style={{
              position: 'absolute',
              top: '14px',
              right: '14px',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(20, 6, 7, 0.72)',
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              cursor: 'pointer',
              zIndex: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={19} />
          </button>

          <div className="tx-modal-media">
            <ProtectedImage
              src={modalImgSrc}
              alt={transaction.title}
              loading="eager"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setImgMeta({
                    src: modalImgSrc,
                    ratio: img.naturalWidth / img.naturalHeight
                  });
                }
              }}
              style={{
                width: '100%',
                height: 'auto',
                maxHeight: '68vh',
                objectFit: 'contain',
                display: 'block'
              }}
            />
          </div>

          <div className="tx-modal-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                {categoryLabel && (
                  <span className="tx-category-tag">
                    {categoryLabel}
                  </span>
                )}
                {transaction.location && (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.78rem',
                    color: 'var(--text-muted)',
                    fontWeight: 600
                  }}>
                    <MapPin size={13} color="var(--maroon-primary)" />
                    {transaction.location}
                  </span>
                )}
              </div>

              <h2
                id="tx-modal-title"
                className="font-serif"
                style={{
                  fontSize: 'clamp(1.35rem, 2.4vw, 1.75rem)',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  lineHeight: '1.22',
                  margin: 0
                }}
              >
                {transaction.title}
              </h2>

              {transaction.subtitle && (
                <p style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  color: 'var(--maroon-primary)',
                  lineHeight: '1.45',
                  margin: 0
                }}>
                  {transaction.subtitle}
                </p>
              )}

              {transaction.note && (
                <p style={{
                  fontSize: '0.92rem',
                  color: 'var(--text-secondary)',
                  lineHeight: '1.6',
                  margin: 0,
                  whiteSpace: 'pre-line'
                }}>
                  {transaction.note}
                </p>
              )}
            </div>

            {messengerUrl && (
              <a
                href={messengerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{
                  width: '100%',
                  padding: '12px 18px',
                  borderRadius: '24px',
                  background: 'linear-gradient(135deg, #0084FF 0%, #00C6FF 100%)',
                  color: '#FFFFFF',
                  fontSize: '0.9rem',
                  marginTop: '20px'
                }}
              >
                <MessengerIcon size={18} /> Inquire About Similar Watches
              </a>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .tx-modal-dialog {
          display: flex;
          flex-direction: column;
          overflow-y: auto;
        }
        .tx-modal-media {
          background: #140607;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          flex-shrink: 0;
          overflow: hidden;
        }
        .tx-modal-body {
          padding: 20px 22px 22px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        .tx-modal-backdrop.is-opening {
          animation: txBackdropIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .tx-modal-backdrop.is-closing {
          animation: txBackdropOut 0.26s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
        .tx-modal-dialog.is-opening {
          animation: txModalIn 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .tx-modal-dialog.is-closing {
          animation: txModalOut 0.26s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
        @keyframes txBackdropIn {
          from {
            opacity: 0;
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
          }
          to {
            opacity: 1;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
          }
        }
        @keyframes txBackdropOut {
          from {
            opacity: 1;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
          }
          to {
            opacity: 0;
            backdrop-filter: blur(0px);
            -webkit-backdrop-filter: blur(0px);
          }
        }
        @keyframes txModalIn {
          from {
            opacity: 0;
            transform: translate3d(0, 18px, 0) scale(0.95);
            border-radius: 30px;
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 22px;
          }
        }
        @keyframes txModalOut {
          from {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 22px;
          }
          to {
            opacity: 0;
            transform: translate3d(0, 14px, 0) scale(0.96);
            border-radius: 30px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tx-modal-backdrop.is-opening,
          .tx-modal-backdrop.is-closing,
          .tx-modal-dialog.is-opening,
          .tx-modal-dialog.is-closing {
            animation-duration: 0.01ms !important;
          }
        }
        .tx-category-tag {
          display: inline-flex;
          align-items: center;
          font-size: 0.66rem;
          font-weight: 800;
          letter-spacing: 0.9px;
          text-transform: uppercase;
          color: #FFFFFF;
          background: var(--maroon-gradient);
          padding: 4px 10px;
          border-radius: 6px;
          box-shadow: 0 2px 8px rgba(127, 29, 29, 0.22);
        }
      `}</style>
    </>,
    document.body
  );
}
