import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, AlertCircle, Share2, Check } from 'lucide-react';
import { fetchWatchById, fetchAboutSettings } from '../utils/api';
import { formatPrice, getWhatsAppUrl, getImageUrl, getMessengerUrl, getSaleInfo } from '../utils/format';
import { shareWatch } from '../utils/share';
import ProtectedImage from '../components/ProtectedImage';
import MessengerIcon from '../components/MessengerIcon';
import WhatsAppIcon from '../components/WhatsAppIcon';

export default function WatchDetailPage() {
  const { id } = useParams();

  const [watch, setWatch] = useState(null);
  const [about, setAbout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [shareState, setShareState] = useState('idle'); // 'idle' | 'copied' | 'shared'
  const shareTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      document.title = 'Watch Lab Cebu';
    };
  }, []);

  useEffect(() => {
    if (!watch) return;
    const brand = String(watch.brand || '').trim();
    const name = String(watch.name || '').trim();
    const fullName = brand && !name.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${name}` : name;
    document.title = fullName ? `${fullName} | Watch Lab Cebu` : 'Watch Lab Cebu';
  }, [watch]);

  const handleShare = async () => {
    if (!watch) return;
    const result = await shareWatch(watch);
    if (result === 'copied' || result === 'shared') {
      setShareState(result);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => {
        setShareState('idle');
        shareTimerRef.current = null;
      }, 2200);
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [res, aboutRes] = await Promise.all([
          fetchWatchById(id),
          fetchAboutSettings().catch(() => null)
        ]);
        if (!active) return;
        if (res && res.watch) {
          setWatch(res.watch);
          setSelectedImgIndex(0);
        } else {
          setError('Watch listing not found.');
        }
        if (aboutRes && aboutRes.about) {
          setAbout(aboutRes.about);
        }
      } catch (err) {
        if (active) setError('Failed to load watch details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '100px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading watch details...
      </div>
    );
  }

  if (error || !watch) {
    return (
      <div className="container" style={{ padding: '80px 0', textAlign: 'center' }}>
        <div className="glass-card" style={{ maxWidth: '500px', margin: '0 auto', padding: '40px' }}>
          <AlertCircle size={48} color="#DC2626" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontSize: '1.4rem', marginBottom: '12px' }}>{error || 'Watch Not Found'}</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            The requested timepiece could not be found or has been removed from inventory.
          </p>
          <Link to="/collection" className="btn btn-red">
            Back to Watch Collection
          </Link>
        </div>
      </div>
    );
  }

  const isAvailable = watch.stock > 0;
  const sale = getSaleInfo(watch);
  const whatsappUrl = getWhatsAppUrl(watch.name, sale.salePrice, about);
  const messengerUrl = getMessengerUrl(watch.name, sale.salePrice, about);

  return (
    <div className="page-fade-in" style={{ padding: '40px 0 80px' }}>
      <div className="container">
        {/* Back Button */}
        <Link
          to="/collection"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            fontSize: '0.95rem',
            marginBottom: '32px',
            transition: 'color 0.2s',
            fontWeight: 500
          }}
        >
          <ArrowLeft size={18} /> Back to Collection
        </Link>

        {/* Main Details Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '48px',
          alignItems: 'start'
        }}>
          {/* Left: Watch Images & Gallery Thumbnails */}
          {(() => {
            const watchImages = Array.isArray(watch.images) && watch.images.length > 0
              ? watch.images
              : [watch.image_url];
            const currentImg = watchImages[selectedImgIndex] || watch.image_url;

            return (
              <div className="glass-card" style={{ padding: '16px', borderRadius: '24px', overflow: 'hidden' }}>
                <div style={{
                  width: '100%',
                  paddingTop: '100%', // 1:1 Square Ratio
                  position: 'relative',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  background: '#F3F4F6'
                }}>
                  <ProtectedImage
                    src={getImageUrl(currentImg)}
                    alt={watch.name}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transition: 'all 0.3s ease'
                    }}
                  />
                </div>

                {/* Gallery Thumbnails if multiple photos */}
                {watchImages.length > 1 && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    marginTop: '16px',
                    overflowX: 'auto',
                    paddingBottom: '4px'
                  }}>
                    {watchImages.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImgIndex(idx)}
                        style={{
                          width: '64px',
                          height: '64px',
                          borderRadius: '12px',
                          overflow: 'hidden',
                          border: selectedImgIndex === idx ? '2px solid var(--maroon-primary)' : '2px solid transparent',
                          padding: 0,
                          background: 'none',
                          cursor: 'pointer',
                          flexShrink: 0,
                          opacity: selectedImgIndex === idx ? 1 : 0.6,
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <ProtectedImage
                          src={getImageUrl(img)}
                          alt={`${watch.name} view ${idx + 1}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Right: Watch Info */}
          <div>
            {/* Brand */}
            <div style={{
              fontSize: '0.85rem',
              fontWeight: 800,
              color: 'var(--red-primary)',
              letterSpacing: '2px',
              textTransform: 'uppercase',
              marginBottom: '8px'
            }}>
              {watch.brand}
            </div>

            {/* Watch Name */}
            <h1 className="font-serif" style={{
              fontSize: 'clamp(1.8rem, 4vw, 2.5rem)',
              fontWeight: 700,
              color: 'var(--text-primary)',
              lineHeight: '1.25',
              marginBottom: '16px'
            }}>
              {watch.name}
            </h1>

            {/* Badges Row */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '24px' }}>
              {watch.condition === 'Brand New' ? (
                <span className="badge badge-brand-new" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                  Brand New
                </span>
              ) : (
                <span className="badge badge-pre-owned" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                  Pre-Owned
                </span>
              )}

              {isAvailable ? (
                <span className="badge badge-available" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                  Available ({watch.stock} in stock)
                </span>
              ) : (
                <span className="badge badge-sold-out" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                  Sold Out
                </span>
              )}
            </div>

            {/* Price Box */}
            <div className="glass-card" style={{
              padding: '24px',
              marginBottom: '32px',
              background: 'rgba(127, 29, 29, 0.04)',
              border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {sale.isOnSale ? 'Sale Price (Philippine Pesos)' : 'Listed Price (Philippine Pesos)'}
                </span>
                {sale.isOnSale && (
                  <span className="badge-sale" style={{ fontSize: '0.75rem', padding: '4px 10px' }}>
                    {sale.label || 'SALE'} • SAVE {formatPrice(sale.savings)} ({sale.discountPercent}% OFF)
                  </span>
                )}
              </div>
              <div className="sale-price-wrap" style={{ alignItems: 'baseline', gap: '14px' }}>
                {sale.isOnSale && (
                  <span className="price-original" style={{ fontSize: '1.35rem' }}>
                    {formatPrice(sale.originalPrice)}
                  </span>
                )}
                <span style={{
                  fontSize: '2.4rem',
                  fontWeight: 800,
                  color: 'var(--maroon-primary)',
                  lineHeight: 1.1
                }}>
                  {formatPrice(sale.salePrice)}
                </span>
              </div>
            </div>

            {/* Contact Inquiry & Share Buttons */}
            <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {messengerUrl && (
                <a
                  href={messengerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                  style={{
                    width: '100%',
                    padding: '16px 24px',
                    fontSize: '1.1rem',
                    borderRadius: '30px',
                    background: 'linear-gradient(135deg, #0084FF 0%, #00C6FF 100%)',
                    color: '#FFFFFF'
                  }}
                >
                  <MessengerIcon size={22} /> Chat About This Watch on Messenger
                </a>
              )}
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-whatsapp"
                  style={{
                    width: '100%',
                    padding: '14px 24px',
                    fontSize: '1rem',
                    borderRadius: '30px'
                  }}
                >
                  <WhatsAppIcon size={21} /> Inquire via WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={handleShare}
                className="btn"
                style={{
                  width: '100%',
                  padding: '13px 24px',
                  fontSize: '0.96rem',
                  borderRadius: '30px',
                  background: shareState === 'copied' || shareState === 'shared' ? '#ECFDF5' : '#FFFFFF',
                  color: shareState === 'copied' || shareState === 'shared' ? '#065F46' : 'var(--maroon-primary)',
                  border: shareState === 'copied' || shareState === 'shared'
                    ? '1px solid rgba(5, 150, 105, 0.45)'
                    : '1px solid rgba(127, 29, 29, 0.35)',
                  boxShadow: '0 2px 10px rgba(0, 0, 0, 0.04)'
                }}
              >
                {shareState === 'copied' ? (
                  <>
                    <Check size={19} /> Link Copied!
                  </>
                ) : shareState === 'shared' ? (
                  <>
                    <Check size={19} /> Shared!
                  </>
                ) : (
                  <>
                    <Share2 size={19} /> Share This Watch
                  </>
                )}
              </button>
            </div>

            {/* Specs & Description */}
            <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: '24px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
                Watch Overview & Description
              </h3>
              <p style={{
                color: 'var(--text-secondary)',
                fontSize: '0.98rem',
                lineHeight: '1.7',
                whiteSpace: 'pre-line'
              }}>
                {watch.description}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
