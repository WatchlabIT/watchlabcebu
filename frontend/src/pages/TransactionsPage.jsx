import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import ProtectedImage from '../components/ProtectedImage';
import ScrollReveal from '../components/ScrollReveal';
import TransactionModal from '../components/TransactionModal';
import { fetchTransactions, fetchAboutSettings } from '../utils/api';
import { getImageUrl, formatTxCategory } from '../utils/format';

export default function TransactionsPage() {
  const [activeFilter, setActiveFilter] = useState('All');
  const [transactions, setTransactions] = useState([]);
  const [about, setAbout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState(null);

  const openTxModal = (tx) => {
    setSelectedTx(tx);
  };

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
            {filteredTransactions.map((tx, idx) => {
              const categoryLabel = formatTxCategory(tx);
              return (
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
                      height: '100%',
                      cursor: 'pointer'
                    }}
                  >
                    {/* Photo Area (unified across desktop & mobile; full details open in popup) */}
                    <div
                      className="tx-card-media"
                      style={{
                        position: 'relative',
                        width: '100%',
                        paddingTop: '125%',
                        background: '#140607',
                        overflow: 'hidden',
                        flexShrink: 0
                      }}
                    >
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

                      {categoryLabel && (
                        <div className="tx-card-badge">
                          {categoryLabel}
                        </div>
                      )}

                      <div className="tx-card-overlay">
                        <h3 className="tx-card-title">
                          {tx.title}
                        </h3>
                      </div>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </div>

      <TransactionModal
        transaction={selectedTx}
        about={about}
        onClose={() => setSelectedTx(null)}
      />

      <style>{`
        /* Unified photo-card look on desktop & mobile (details open in popup modal) */
        .tx-card {
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1),
                      box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .tx-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 18px 36px rgba(127, 29, 29, 0.16);
        }
        .tx-card-media > .protected-image-container {
          transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .tx-card:hover .tx-card-media > .protected-image-container {
          transform: scale(1.04);
        }
        .tx-card-badge {
          position: absolute;
          top: 12px;
          right: 12px;
          background: rgba(20, 6, 7, 0.76);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          color: #FFFFFF;
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          max-width: calc(100% - 24px);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          z-index: 6;
        }
        .tx-card-overlay {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          padding: 42px 14px 14px;
          background: linear-gradient(to top, rgba(20, 4, 5, 0.9) 0%, rgba(20, 4, 5, 0.5) 55%, transparent 100%);
          color: #FFFFFF;
          z-index: 6;
          pointer-events: none;
        }
        .tx-card-title {
          font-size: 1.05rem;
          font-weight: 700;
          line-height: 1.25;
          margin: 0;
          color: #FFFFFF;
          font-family: var(--font-serif);
          text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        @media (prefers-reduced-motion: reduce) {
          .tx-card,
          .tx-card-media > .protected-image-container {
            transition: none !important;
          }
          .tx-card:hover,
          .tx-card:hover .tx-card-media > .protected-image-container {
            transform: none !important;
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
            top: 6px;
            right: 6px;
            padding: 2px 6px;
            border-radius: 5px;
            font-size: 0.48rem;
            letter-spacing: 0.35px;
            max-width: calc(100% - 12px);
          }
          .tx-card-overlay {
            padding: 18px 7px 7px;
          }
          .tx-card-title {
            font-size: 0.64rem;
            line-height: 1.18;
          }
        }
      `}</style>
    </div>
  );
}
