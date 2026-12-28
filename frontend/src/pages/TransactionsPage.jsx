import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import ProtectedImage from '../components/ProtectedImage';
import ScrollReveal from '../components/ScrollReveal';
import { fetchTransactions } from '../utils/api';
import { getImageUrl } from '../utils/format';

export default function TransactionsPage() {
  const [activeFilter, setActiveFilter] = useState('All');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const res = await fetchTransactions();
        const validList = (res && Array.isArray(res.transactions))
          ? res.transactions.filter(tx => tx && tx.title && (tx.image_url || tx.image))
          : [];
        setTransactions(validList);
      } catch (err) {
        console.error('Error fetching transactions:', err);
        setTransactions([]);
      } finally {
        setLoading(false);
      }
    }
    loadData();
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
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
            gap: '24px'
          }}>
            {filteredTransactions.map((tx, idx) => (
              <ScrollReveal key={tx.id} animation="up" delay={(idx % 4) * 80}>
                <div
                  className="glass-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    position: 'relative'
                  }}
                >
                  {/* Image Container */}
                  <div style={{
                    position: 'relative',
                    width: '100%',
                    paddingTop: '125%',
                    background: '#000',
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
                    <div style={{
                      position: 'absolute',
                      top: '12px',
                      right: '12px',
                      background: 'rgba(0, 0, 0, 0.75)',
                      backdropFilter: 'blur(8px)',
                      color: '#FFFFFF',
                      padding: '4px 12px',
                      borderRadius: '12px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      zIndex: 3
                    }}>
                      {tx.badge}
                    </div>

                    {/* Banner Overlay */}
                    <div style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      padding: '16px 14px',
                      background: 'linear-gradient(to top, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.82) 70%, transparent 100%)',
                      color: '#FFFFFF',
                      zIndex: 4,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}>
                      <h3 style={{
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        lineHeight: '1.2',
                        margin: 0,
                        color: '#FFFFFF',
                        fontFamily: 'var(--font-serif)'
                      }}>
                        {tx.title}
                      </h3>
                      <p style={{
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        margin: 0,
                        color: '#E2E8F0',
                        lineHeight: '1.3'
                      }}>
                        {tx.subtitle}
                      </p>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
