import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, RefreshCw, X, MapPin } from 'lucide-react';
import ProtectedImage from '../components/ProtectedImage';
import ScrollReveal from '../components/ScrollReveal';
import MessengerIcon from '../components/MessengerIcon';
import { fetchTransactions, fetchAboutSettings } from '../utils/api';
import { getImageUrl, getMessengerUrl } from '../utils/format';

export default function TransactionsPage() {
  const [activeFilter, setActiveFilter] = useState('All');
  const [transactions, setTransactions] = useState([]);
  const [about, setAbout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState(null);
  const [isClosingModal, setIsClosingModal] = useState(false);
  const closeTimerRef = useRef(null);

  const openTxModal = (tx) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosingModal(false);
    setSelectedTx(tx);
  };

  const closeTxModal = () => {
    if (!selectedTx || isClosingModal) return;
    setIsClosingModal(true);
    closeTimerRef.current = setTimeout(() => {
      setSelectedTx(null);
      setIsClosingModal(false);
      closeTimerRef.current = null;
    }, 280);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!selectedTx) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') closeTxModal();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedTx, isClosingModal]);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoading(true);
      try {
        const [res, aboutRes] = await Promise.all([
          fetchTransactions(),
          fetchAboutSettings().catch(() => null)
        ]);
        if (!active) return;
        const validList = (res && Array.isArray(res.transactions))
          ? res.transactions.filter(tx => tx && tx.title && (tx.image_url || tx.image))
          : [];
        setTransactions(validList);
        if (aboutRes && aboutRes.about) setAbout(aboutRes.about);
      } catch (err) {
        console.error('Error fetching transactions:', err);
        if (active) setTransactions([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    return () => { active = false; };
  }, []);

  const filteredTransactions = transactions.filter(tx => {
    if (!tx || !tx.title || (!tx.image_url && !tx.image)) return false;
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Deliveries') {
      return tx.category === 'Deliveries' || tx.category === 'Express Deliveries';
    }
    if (activeFilter === 'Shipping') {
      return tx.category === 'Shipping' || tx.category === 'Out of Town';
    }
    return tx.category === activeFilter;
  });

  return (
    <div className="page-fade-in" style={{ padding: '24px 0 80px' }}>
      <div className="container">
        {/* Header Bar matching Reference Photo */}
        <div style={{
          marginBottom: '40px',
          borderBottom: '1px solid var(--border-glass)',
          paddingBottom: '32px'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.85rem',
            fontWeight: 800,
            color: 'var(--maroon-primary)',
            letterSpacing: '2.5px',
            textTransform: 'uppercase',
            marginBottom: '10px'
          }}>
            <ShieldCheck size={18} color="var(--maroon-primary)" /> CLIENT HANDOVERS
          </div>

          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px'
          }}>
            <h1 className="font-serif gradient-text" style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              fontWeight: 800,
              letterSpacing: '-0.5px',
              margin: 0
            }}>
              Recent Transactions
            </h1>
          </div>

          <p style={{ marginTop: '16px', color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '680px' }}>
            Real client handovers, in-person meetups, and courier deliveries. Every watch listed at Watch Lab Cebu is 100% authentic and verified.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="horizontal-watch-slider" style={{ display: 'flex', gap: '10px', marginBottom: '32px', overflowX: 'auto', paddingBottom: '6px' }}>
          {['All', 'Meetups', 'Deliveries', 'Shipping'].map((category) => (
            <button
              key={category}
              onClick={() => setActiveFilter(category)}
              className="btn"
              style={{
                padding: '10px 22px',
                fontSize: '0.88rem',
                borderRadius: '25px',
                background: activeFilter === category ? 'var(--maroon-gradient)' : '#FFFFFF',
                color: activeFilter === category ? '#FFFFFF' : 'var(--text-primary)',
                border: activeFilter === category ? 'none' : '1px solid #D1D5DB',
                fontWeight: activeFilter === category ? 700 : 500,
                boxShadow: activeFilter === category ? 'var(--shadow-maroon)' : 'none',
                whiteSpace: 'nowrap',
                transition: 'all 0.25 ease'
              }}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Transactions Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--text-muted)' }}>
            <RefreshCw size={28} className="spin" style={{ marginBottom: '12px' }} />
            <div>Loading client transactions...</div>
          </div>
        ) : (
          <div
            className="tx-grid-container"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: '24px'
            }}
          >
            {filteredTransactions.map((tx, idx) => (
              <ScrollReveal key={tx.id} animation="up" delay={(idx % 4) * 80}>
                <div
                  className="glass-card tx-card"
                  role="button"
                  tabIndex={0}
                  aria-label={`View transaction details for ${tx.title}`}
                  onClick={() => openTxModal(tx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTxModal(tx);
                    }
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    position: 'relative',
                    cursor: 'pointer'
                  }}
                >
                  {/* Clean Photo Card — Title Only (Description Opens in Popup) */}
                  <div style={{
                    position: 'relative',
                    width: '100%',
                    paddingTop: '125%',
                    background: '#140607',
                    overflow: 'hidden'
                  }}>
                    <ProtectedImage
                      src={getImageUrl(tx.image_url || tx.image)}
                      alt={tx.title}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />

                    {/* Top Category Badge */}
                    {(tx.badge || tx.category) && (
                      <div
                        className="tx-card-badge"
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: 'rgba(20, 6, 7, 0.72)',
                          backdropFilter: 'blur(8px)',
                          WebkitBackdropFilter: 'blur(8px)',
                          color: '#FFFFFF',
                          padding: '4px 12px',
                          borderRadius: '12px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          letterSpacing: '0.2px',
                          zIndex: 3
                        }}
                      >
                        {tx.badge || tx.category}
                      </div>
                    )}

                    {/* Minimal Bottom Title Scrim (No Description on Main Grid) */}
                    <div
                      className="tx-card-overlay"
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        padding: '32px 14px 14px',
                        background: 'linear-gradient(to top, rgba(20, 4, 5, 0.88) 0%, rgba(20, 4, 5, 0.48) 52%, transparent 100%)',
                        color: '#FFFFFF',
                        zIndex: 4
                      }}
                    >
                      <h3
                        className="tx-card-title"
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 700,
                          lineHeight: '1.25',
                          margin: 0,
                          color: '#FFFFFF',
                          fontFamily: 'var(--font-serif)',
                          textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)'
                        }}
                      >
                        {tx.title}
                      </h3>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        )}
      </div>

      {/* Transaction Details Popup Modal (Portaled for True Blurred Backdrop) */}
      {selectedTx && typeof document !== 'undefined' && createPortal(
        <div
          onClick={closeTxModal}
          className={`tx-modal-backdrop ${isClosingModal ? 'is-closing' : 'is-opening'}`}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(24, 5, 6, 0.62)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tx-modal-title"
            onClick={(e) => e.stopPropagation()}
            className={`tx-modal-dialog ${isClosingModal ? 'is-closing' : 'is-opening'}`}
            style={{
              width: '100%',
              maxWidth: '780px',
              maxHeight: '90vh',
              background: '#FFFFFF',
              borderRadius: '22px',
              overflow: 'hidden',
              position: 'relative',
              boxShadow: '0 28px 70px rgba(24, 5, 6, 0.45)',
              display: 'grid'
            }}
          >
            <button
              type="button"
              aria-label="Close transaction details"
              onClick={closeTxModal}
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
                src={getImageUrl(selectedTx.image_url || selectedTx.image)}
                alt={selectedTx.title}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: 'block'
                }}
              />
            </div>

            <div className="tx-modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  {(selectedTx.badge || selectedTx.category) && (
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '9999px',
                      background: 'rgba(127, 29, 29, 0.08)',
                      color: 'var(--maroon-primary)',
                      border: '1px solid var(--border-subtle)',
                      letterSpacing: '0.4px',
                      textTransform: 'uppercase'
                    }}>
                      {selectedTx.badge || selectedTx.category}
                    </span>
                  )}
                  {(selectedTx.location || selectedTx.category) && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.76rem',
                      color: 'var(--text-muted)',
                      fontWeight: 600
                    }}>
                      <MapPin size={13} color="var(--maroon-primary)" />
                      {[selectedTx.location, selectedTx.category].filter(Boolean).join(' • ')}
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
                  {selectedTx.title}
                </h2>

                {selectedTx.subtitle && (
                  <p style={{
                    fontSize: '1rem',
                    fontWeight: 700,
                    color: 'var(--maroon-primary)',
                    lineHeight: '1.45',
                    margin: 0
                  }}>
                    {selectedTx.subtitle}
                  </p>
                )}

                {selectedTx.note && (
                  <p style={{
                    fontSize: '0.92rem',
                    color: 'var(--text-secondary)',
                    lineHeight: '1.6',
                    margin: 0,
                    whiteSpace: 'pre-line'
                  }}>
                    {selectedTx.note}
                  </p>
                )}
              </div>

              {(() => {
                const messengerUrl = getMessengerUrl('', 0, about);
                if (!messengerUrl) return null;
                return (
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
                );
              })()}
            </div>
          </div>
        </div>,
        document.body
      )}

      <style>{`
        .tx-modal-dialog {
          grid-template-columns: 1fr;
          overflow-y: auto;
        }
        .tx-modal-media {
          background: #140607;
          height: 300px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px;
        }
        .tx-modal-body {
          padding: 22px 22px 24px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow-y: auto;
        }
        @media (min-width: 680px) {
          .tx-modal-dialog {
            grid-template-columns: minmax(280px, 50%) minmax(0, 50%);
            min-height: 430px;
          }
          .tx-modal-media {
            height: 100%;
            min-height: 430px;
            padding: 14px;
          }
          .tx-modal-body {
            padding: 28px 30px;
          }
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

        @media (max-width: 768px) {
          .tx-grid-container {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 8px !important;
          }
          .tx-card {
            border-radius: 10px !important;
          }
          .tx-card-badge {
            top: 6px !important;
            right: 6px !important;
            padding: 2px 6px !important;
            border-radius: 8px !important;
            font-size: 0.48rem !important;
            max-width: calc(100% - 12px);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .tx-card-overlay {
            padding: 18px 7px 7px !important;
          }
          .tx-card-title {
            font-size: 0.64rem !important;
            line-height: 1.18 !important;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }
        }
      `}</style>
    </div>
  );
}
