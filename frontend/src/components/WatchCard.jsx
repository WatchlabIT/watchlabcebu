import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Eye } from 'lucide-react';
import { formatPrice, getImageUrl, getMessengerUrl, getSaleInfo } from '../utils/format';
import ProtectedImage from './ProtectedImage';

export default function WatchCard({ watch, viewMode, about = null }) {
  const navigate = useNavigate();
  const isAvailable = watch.stock > 0;
  const isList = viewMode === 'list';
  const sale = getSaleInfo(watch);
  const messengerUrl = getMessengerUrl(watch.name, watch.price, about);

  const openWatch = () => navigate(`/watch/${watch.id}`);

  const handleCardKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openWatch();
    }
  };

  return (
    <div
      className={`glass-card watch-card ${isList ? 'watch-card-list' : ''}`}
      role="link"
      tabIndex={0}
      aria-label={`View details for ${watch.brand} ${watch.name}`}
      onClick={openWatch}
      onKeyDown={handleCardKeyDown}
      style={{
        display: 'flex',
        flexDirection: isList ? 'row' : 'column',
        overflow: 'hidden',
        height: '100%',
        position: 'relative',
        cursor: 'pointer'
      }}
    >
      {/* Top Image Container - Zoomed Out With Breathing Space */}
      <div className="watch-card-img-container" style={{
        position: 'relative',
        width: isList ? '138px' : '100%',
        minWidth: isList ? '138px' : undefined,
        height: isList ? '138px' : undefined,
        paddingTop: isList ? 0 : '88%',
        background: '#F4F1F0',
        overflow: 'hidden',
        flexShrink: 0
      }}>
        <div style={{
          position: 'absolute',
          inset: isList ? '8px' : '14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <ProtectedImage
            src={getImageUrl(watch.image_url)}
            alt={watch.name}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              borderRadius: '10px'
            }}
          />
        </div>
      </div>

      {/* Card Content Body - Generous Breathing Space */}
      <div className="watch-card-body" style={{
        padding: isList ? '16px 20px' : '22px 22px 20px',
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        justifyContent: 'space-between',
        gap: isList ? '10px' : '16px'
      }}>
        <div>
          {/* Top Line: Brand & Gender */}
          <div className="watch-card-header" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '8px'
          }}>
            <div style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              color: 'var(--maroon-primary)',
              letterSpacing: '1.5px',
              textTransform: 'uppercase'
            }}>
              {watch.brand}
            </div>

            {watch.gender && (
              <span style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                background: '#F3F4F6',
                padding: '3px 9px',
                borderRadius: '10px',
                letterSpacing: '0.5px',
                textTransform: 'uppercase',
                border: '1px solid var(--border-glass)'
              }}>
                {watch.gender}
              </span>
            )}
          </div>

          {/* Watch Title */}
          <h3 className="font-serif watch-card-title" style={{
            fontSize: isList ? '1.05rem' : '1.14rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            lineHeight: '1.4',
            marginBottom: '8px',
            display: '-webkit-box',
            WebkitLineClamp: isList ? 1 : 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden'
          }}>
            {watch.name}
          </h3>

          {/* Price */}
          <div className="watch-card-price sale-price-wrap" style={{
            fontSize: isList ? '1.2rem' : '1.35rem',
            marginBottom: isList ? '10px' : '14px'
          }}>
            {sale.isOnSale ? (
              <>
                <span className="price-original" style={{ fontSize: isList ? '0.88rem' : '0.96rem' }}>
                  {formatPrice(sale.originalPrice)}
                </span>
                <span className="price-sale">{formatPrice(sale.salePrice)}</span>
                <span className="badge-sale">-{sale.discountPercent}%</span>
              </>
            ) : (
              <span className="price-sale">{formatPrice(watch.price)}</span>
            )}
          </div>

          {/* Badges Container inside Card Body */}
          <div className="watch-card-badges" style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center'
          }}>
            {watch.condition === 'Brand New' ? (
              <span className="badge badge-brand-new" style={{ fontSize: '0.72rem', padding: '4px 11px', borderRadius: '20px' }}>
                Brand New
              </span>
            ) : (
              <span className="badge badge-pre-owned" style={{ fontSize: '0.72rem', padding: '4px 11px', borderRadius: '20px' }}>
                Pre-Owned
              </span>
            )}

            {isAvailable ? (
              <span className="badge badge-available" style={{ fontSize: '0.72rem', padding: '4px 11px', borderRadius: '20px' }}>
                Available ({watch.stock})
              </span>
            ) : (
              <span className="badge badge-sold-out" style={{ fontSize: '0.72rem', padding: '4px 11px', borderRadius: '20px' }}>
                Sold Out
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="watch-card-actions" style={{
          display: 'grid',
          gridTemplateColumns: messengerUrl ? '1fr 1fr' : '1fr',
          gap: '12px',
          marginTop: 'auto',
          paddingTop: isList ? '10px' : '14px',
          borderTop: '1px solid var(--border-glass)'
        }}>
          <Link
            to={`/watch/${watch.id}`}
            onClick={(e) => e.stopPropagation()}
            className="btn btn-secondary"
            style={{ fontSize: '0.84rem', padding: isList ? '8px 8px' : '10px 10px' }}
          >
            <Eye size={15} /> Details
          </Link>

          {messengerUrl && (
            <a
              href={messengerUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="btn"
              style={{
                fontSize: '0.84rem',
                padding: isList ? '8px 8px' : '10px 10px',
                background: 'linear-gradient(135deg, #0084FF 0%, #00C6FF 100%)',
                color: '#FFFFFF'
              }}
              title="Inquire about this watch on Facebook Messenger"
            >
              <MessageSquare size={15} /> Chat
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
