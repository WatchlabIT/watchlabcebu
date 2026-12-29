import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Sparkles, MapPin, ChevronLeft, ChevronRight } from 'lucide-react';
import WatchCard from '../components/WatchCard';
import ProtectedImage from '../components/ProtectedImage';
import ScrollReveal from '../components/ScrollReveal';
import MessengerIcon from '../components/MessengerIcon';
import TransactionModal from '../components/TransactionModal';
import { fetchWatches, fetchTransactions, fetchAboutSettings } from '../utils/api';
import { getImageUrl, getMessengerUrl, formatPrice, getSaleInfo, formatTxCategory } from '../utils/format';

const HERO_SLIDE_DURATION_MS = 5000;

export default function HomePage() {
  const [newArrivals, setNewArrivals] = useState([]);
  const [heroWatches, setHeroWatches] = useState([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [outgoingHero, setOutgoingHero] = useState(null);
  const [slideDirection, setSlideDirection] = useState('next');
  const [isPaused, setIsPaused] = useState(false);
  const [featuredTransactions, setFeaturedTransactions] = useState([]);
  const [selectedTx, setSelectedTx] = useState(null);
  const [about, setAbout] = useState(null);
  const [loading, setLoading] = useState(true);

  const highlightsScrollRef = useRef(null);
  const txScrollRef = useRef(null);
  const slideStartedAtRef = useRef(0);
  const remainingMsRef = useRef(HERO_SLIDE_DURATION_MS);
  const lastSlideKeyRef = useRef('');

  const scrollContainer = (ref, direction) => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -300 : 300;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    async function load() {
      try {
        const [allWatchesData, txData, aboutData] = await Promise.all([
          fetchWatches(),
          fetchTransactions(),
          fetchAboutSettings().catch(() => null)
        ]);
        if (aboutData && aboutData.about) {
          setAbout(aboutData.about);
        }

        const watchesList = allWatchesData.watches || [];
        const sortedArrivals = [...watchesList]
          .sort((a, b) => new Date(b.created_at || b.updated_at || 0) - new Date(a.created_at || a.updated_at || 0))
          .slice(0, 4);
        setNewArrivals(sortedArrivals);
        const featuredList = watchesList.filter(
          (w) =>
            w &&
            (w.is_featured === true ||
              w.is_featured === 'true' ||
              w.is_featured === 'TRUE' ||
              w.is_featured === 1 ||
              w.is_featured === '1')
        );
        const finalHeroList = featuredList.length > 0 ? featuredList : (watchesList.length > 0 ? [watchesList[0]] : []);
        setHeroWatches(finalHeroList);
        setHeroIndex(0);
        setOutgoingHero(null);

        const txList = txData.transactions || [];
        const filteredTx = txList.filter(t => t && t.is_featured !== false && (t.image_url || t.image) && t.title);
        setFeaturedTransactions(filteredTx.slice(0, 4));
      } catch (err) {
        console.error('Error fetching home page data:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const safeHeroIndex = heroWatches.length > 0 ? heroIndex % heroWatches.length : 0;

  const triggerSlideChange = (newIndex, direction) => {
    if (heroWatches.length <= 1) return;
    const boundedNext = ((newIndex % heroWatches.length) + heroWatches.length) % heroWatches.length;
    if (boundedNext === safeHeroIndex) return;
    setOutgoingHero(heroWatches[safeHeroIndex] || null);
    setSlideDirection(direction);
    setHeroIndex(boundedNext);
  };

  const handleNextSlide = () => {
    if (heroWatches.length <= 1) return;
    triggerSlideChange(safeHeroIndex + 1, 'next');
  };

  const handlePrevSlide = () => {
    if (heroWatches.length <= 1) return;
    triggerSlideChange(safeHeroIndex - 1, 'prev');
  };

  const handleDotClick = (idx) => {
    if (idx === safeHeroIndex) return;
    triggerSlideChange(idx, idx > safeHeroIndex ? 'next' : 'prev');
  };

  // Clear outgoing hero after cross-fade animation completes (550ms)
  useEffect(() => {
    if (!outgoingHero) return;
    const timer = setTimeout(() => {
      setOutgoingHero(null);
    }, 550);
    return () => clearTimeout(timer);
  }, [outgoingHero]);

  // Auto-play timer for Hero Slideshow (stays synced with progress bar on pause/resume and resets on slide change)
  useEffect(() => {
    if (heroWatches.length <= 1) return;
    const slideKey = `${safeHeroIndex}-${heroWatches.length}`;
    if (lastSlideKeyRef.current !== slideKey) {
      lastSlideKeyRef.current = slideKey;
      remainingMsRef.current = HERO_SLIDE_DURATION_MS;
    }
    if (isPaused) return;

    slideStartedAtRef.current = Date.now();
    const timer = setTimeout(() => {
      const nextIdx = (safeHeroIndex + 1) % heroWatches.length;
      setOutgoingHero(heroWatches[safeHeroIndex] || null);
      setSlideDirection('next');
      setHeroIndex(nextIdx);
    }, remainingMsRef.current);

    return () => {
      clearTimeout(timer);
      const elapsed = Date.now() - slideStartedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    };
  }, [safeHeroIndex, heroWatches, isPaused]);

  // Preload next slide image for smooth transitions
  useEffect(() => {
    if (heroWatches.length <= 1) return;
    const nextHero = heroWatches[(safeHeroIndex + 1) % heroWatches.length];
    if (nextHero && nextHero.image_url) {
      const preloader = new Image();
      preloader.src = getImageUrl(nextHero.image_url);
    }
  }, [safeHeroIndex, heroWatches]);

  const currentHero = heroWatches[safeHeroIndex] || heroWatches[0] || null;

  return (
    <div className="page-fade-in">
      {/* HERO SECTION */}
      <section style={{
        position: 'relative',
        padding: '44px 0 68px',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, #3B0709 0%, #5E0F12 48%, #2D0506 100%)'
      }}>
        {/* Subtle ambient maroon glow */}
        <div style={{
          position: 'absolute',
          top: '-120px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '720px',
          height: '620px',
          background: 'radial-gradient(circle, rgba(153, 27, 27, 0.35) 0%, rgba(59, 7, 9, 0) 70%)',
          pointerEvents: 'none',
          zIndex: 0
        }} />

        <div className="container" style={{ position: 'relative', zIndex: 1 }}>
          <div className="hero-split-grid">
            {/* Left Content */}
            <ScrollReveal animation="left">
              <div>
                <h1 className="font-serif" style={{
                  fontSize: 'clamp(2.5rem, 5vw, 4rem)',
                  fontWeight: 800,
                  lineHeight: '1.12',
                  marginBottom: '20px',
                  letterSpacing: '-0.5px',
                  color: '#FFFFFF'
                }}>
                  Your Everyday Watch.
                </h1>

                <p style={{
                  fontSize: '1.08rem',
                  color: 'rgba(255, 255, 255, 0.86)',
                  lineHeight: '1.7',
                  marginBottom: '34px',
                  maxWidth: '520px',
                  whiteSpace: 'pre-line'
                }}>
                  Watch Lab Cebu offers an exclusive selection of authentic timepieces, carefully selected for everyday wear from Pre-Owned to Brand New watches that suit your style.
                </p>

                {/* Call-to-action buttons */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
                  <Link
                    to="/collection"
                    className="btn"
                    style={{
                      padding: '14px 32px',
                      fontSize: '1rem',
                      background: '#FFFFFF',
                      color: 'var(--maroon-primary)',
                      boxShadow: '0 10px 26px rgba(0, 0, 0, 0.28)'
                    }}
                  >
                    View Collection <ArrowRight size={18} />
                  </Link>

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
                          padding: '14px 24px',
                          fontSize: '1rem',
                          background: 'linear-gradient(135deg, #0084FF 0%, #00C6FF 100%)',
                          color: '#FFFFFF'
                        }}
                      >
                        <MessengerIcon size={18} /> Chat on Messenger
                      </a>
                    );
                  })()}
                </div>
              </div>
            </ScrollReveal>

            {/* Right Hero Split Card - Photo on the Left, Description & Details on the Right */}
            <ScrollReveal animation="right" delay={150}>
              <div
                style={{ position: 'relative' }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setIsPaused(true);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') setIsPaused(false);
                }}
              >
                <div
                  className={loading ? '' : 'hero-featured-full'}
                  style={{
                    background: '#1C0A0B',
                    position: 'relative',
                    borderRadius: '24px',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.42)'
                  }}
                >
                  {loading ? (
                    /* High-end Luxury Maroon Timepiece Loading Animation */
                    <div className="hero-loading-container" style={{ border: 'none', borderRadius: 0, height: '440px' }}>
                      <div style={{
                        position: 'absolute',
                        width: '280px',
                        height: '280px',
                        borderRadius: '50%',
                        background: 'radial-gradient(circle, rgba(127, 29, 29, 0.16) 0%, rgba(127, 29, 29, 0) 70%)',
                        top: '40%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        pointerEvents: 'none',
                        animation: 'maroonPulseSoft 3s ease-in-out infinite'
                      }} />

                      <div style={{
                        position: 'relative',
                        width: '140px',
                        height: '140px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          borderRadius: '50%',
                          border: '2px dashed rgba(127, 29, 29, 0.3)',
                          animation: 'dialSpinSlow 24s linear infinite'
                        }} />
                        <div style={{
                          position: 'absolute',
                          inset: '10px',
                          borderRadius: '50%',
                          border: '3px solid rgba(127, 29, 29, 0.12)',
                          borderTopColor: 'var(--maroon-primary)',
                          borderRightColor: 'var(--maroon-light)',
                          animation: 'dialSpinFast 2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
                          boxShadow: '0 0 16px rgba(127, 29, 29, 0.22)'
                        }} />
                        <div style={{
                          position: 'absolute',
                          inset: '24px',
                          borderRadius: '50%',
                          border: '2px solid transparent',
                          borderBottomColor: 'var(--maroon-primary)',
                          borderLeftColor: 'rgba(127, 29, 29, 0.45)',
                          animation: 'dialSpinReverse 3.2s ease-in-out infinite'
                        }} />
                        <div style={{
                          position: 'relative',
                          width: '58px',
                          height: '58px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #FFFFFF 0%, #FFF5F5 100%)',
                          boxShadow: '0 4px 14px rgba(127, 29, 29, 0.25), inset 0 0 0 1px rgba(127, 29, 29, 0.2)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}>
                          <div style={{
                            position: 'absolute',
                            top: '15px',
                            left: '27px',
                            width: '4px',
                            height: '16px',
                            background: 'var(--maroon-primary)',
                            borderRadius: '3px',
                            transformOrigin: 'bottom center',
                            animation: 'maroonHandTick 12s linear infinite'
                          }} />
                          <div style={{
                            position: 'absolute',
                            top: '9px',
                            left: '28px',
                            width: '2px',
                            height: '22px',
                            background: 'var(--maroon-light)',
                            borderRadius: '2px',
                            transformOrigin: 'bottom center',
                            animation: 'maroonHandTick 2.4s linear infinite'
                          }} />
                          <div style={{
                            position: 'relative',
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            background: 'var(--maroon-dark)',
                            border: '2px solid #FFFFFF',
                            boxShadow: '0 0 6px rgba(127, 29, 29, 0.6)',
                            zIndex: 4
                          }} />
                        </div>
                      </div>

                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '5px 14px',
                        borderRadius: '20px',
                        background: 'rgba(127, 29, 29, 0.08)',
                        border: '1px solid rgba(127, 29, 29, 0.2)',
                        marginTop: '18px',
                        color: 'var(--maroon-primary)',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        letterSpacing: '1px'
                      }}>
                        <span style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: 'var(--maroon-primary)',
                          display: 'inline-block',
                          animation: 'maroonBeacon 1.8s infinite'
                        }} />
                        CURATING FEATURED TIMEPIECES...
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Fullscreen Edge-to-Edge Watch Photo */}
                      {outgoingHero && (
                        <ProtectedImage
                          key={`outgoing-hero-${outgoingHero.id || 'out'}`}
                          src={getImageUrl(outgoingHero.image_url)}
                          alt={outgoingHero.name}
                          className="hero-animate-fade-out"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center',
                            display: 'block',
                            zIndex: 1
                          }}
                        />
                      )}

                      {currentHero ? (
                        <Link
                          to={`/watch/${currentHero.id}`}
                          className="hero-featured-photo-wrap"
                          aria-label={`View details for ${currentHero.brand ? `${currentHero.brand} ` : ''}${currentHero.name}`}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'block',
                            zIndex: 2,
                            cursor: 'pointer'
                          }}
                        >
                          <ProtectedImage
                            key={`hero-img-${currentHero.id || safeHeroIndex}-${safeHeroIndex}`}
                            src={getImageUrl(currentHero.image_url)}
                            alt={currentHero.name}
                            loading="eager"
                            className={slideDirection === 'next' ? 'hero-animate-next' : 'hero-animate-prev'}
                            style={{
                              position: 'absolute',
                              inset: 0,
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              objectPosition: 'center',
                              display: 'block'
                            }}
                          />
                        </Link>
                      ) : (
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: '#F4F1F0',
                          color: 'var(--text-muted)',
                          padding: '24px',
                          textAlign: 'center',
                          gap: '12px'
                        }}>
                          <p style={{ fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                            No Featured Timepieces Available
                          </p>
                          <Link to="/collection" className="btn btn-outline-maroon" style={{ fontSize: '0.85rem' }}>
                            Explore Collection
                          </Link>
                        </div>
                      )}

                      {/* Subtle Bottom Gradient Scrim for Legible Minimal Text Over Fullscreen Photo */}
                      {currentHero && (
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(to top, rgba(22, 4, 5, 0.92) 0%, rgba(22, 4, 5, 0.62) 26%, rgba(22, 4, 5, 0) 56%)',
                          pointerEvents: 'none',
                          zIndex: 4
                        }} />
                      )}

                      {/* Slideshow Arrow Navigation */}
                      {heroWatches.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              handlePrevSlide();
                            }}
                            aria-label="Previous Slide"
                            style={{
                              position: 'absolute',
                              top: '44%',
                              left: '14px',
                              transform: 'translateY(-50%)',
                              width: '38px',
                              height: '38px',
                              borderRadius: '50%',
                              background: 'rgba(255, 255, 255, 0.88)',
                              border: 'none',
                              color: 'var(--maroon-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              zIndex: 10,
                              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <ChevronLeft size={20} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              handleNextSlide();
                            }}
                            aria-label="Next Slide"
                            style={{
                              position: 'absolute',
                              top: '44%',
                              right: '14px',
                              transform: 'translateY(-50%)',
                              width: '38px',
                              height: '38px',
                              borderRadius: '50%',
                              background: 'rgba(255, 255, 255, 0.88)',
                              border: 'none',
                              color: 'var(--maroon-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              zIndex: 10,
                              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <ChevronRight size={20} />
                          </button>
                        </>
                      )}

                      {/* Minimal Overlay Text Pinned to Bottom */}
                      {currentHero && (
                        <div
                          key={`hero-text-${currentHero.id || safeHeroIndex}-${safeHeroIndex}`}
                          className="hero-text-animate"
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            padding: '24px 26px 22px',
                            zIndex: 8,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px'
                          }}
                        >
                          <div style={{
                            fontSize: '0.68rem',
                            color: 'rgba(255, 255, 255, 0.82)',
                            fontWeight: 700,
                            letterSpacing: '2.2px',
                            textTransform: 'uppercase',
                            textShadow: '0 1px 6px rgba(0, 0, 0, 0.5)'
                          }}>
                            FEATURED TIMEPIECE {heroWatches.length > 1 ? `(${safeHeroIndex + 1}/${heroWatches.length})` : ''}
                          </div>

                          <div style={{
                            display: 'flex',
                            alignItems: 'flex-end',
                            justifyContent: 'space-between',
                            gap: '12px',
                            flexWrap: 'nowrap'
                          }}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <Link
                                to={`/watch/${currentHero.id}`}
                                className="font-serif"
                                style={{
                                  fontSize: 'clamp(1.25rem, 2.2vw, 1.55rem)',
                                  fontWeight: 800,
                                  color: '#FFFFFF',
                                  textDecoration: 'none',
                                  lineHeight: '1.22',
                                  letterSpacing: '-0.015em',
                                  display: 'block',
                                  textShadow: '0 2px 10px rgba(0, 0, 0, 0.55)'
                                }}
                              >
                                {currentHero.brand && !(currentHero.name || '').toLowerCase().startsWith(currentHero.brand.toLowerCase())
                                  ? `${currentHero.brand} ${currentHero.name}`
                                  : currentHero.name}
                              </Link>
                              {(() => {
                                const heroSale = getSaleInfo(currentHero);
                                return (
                                  <div className="sale-price-wrap" style={{ marginTop: '4px', fontSize: '1.25rem', gap: '8px' }}>
                                    {heroSale.isOnSale && (
                                      <span
                                        style={{
                                          color: 'rgba(255, 255, 255, 0.65)',
                                          textDecoration: 'line-through',
                                          fontSize: '0.94rem',
                                          fontWeight: 500
                                        }}
                                      >
                                        {formatPrice(heroSale.originalPrice)}
                                      </span>
                                    )}
                                    <span
                                      style={{
                                        color: '#FFFFFF',
                                        fontWeight: 800,
                                        textShadow: '0 2px 8px rgba(0, 0, 0, 0.55)'
                                      }}
                                    >
                                      {formatPrice(currentHero.price)}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>

                            <Link
                              to={`/watch/${currentHero.id}`}
                              className="hero-view-details-link"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                color: 'rgba(255, 255, 255, 0.92)',
                                fontSize: '0.86rem',
                                fontWeight: 600,
                                letterSpacing: '0.01em',
                                textDecoration: 'none',
                                flexShrink: 0,
                                whiteSpace: 'nowrap',
                                paddingBottom: '2px',
                                textShadow: '0 2px 8px rgba(0, 0, 0, 0.55)',
                                transition: 'color 0.2s ease, opacity 0.2s ease'
                              }}
                            >
                              View Details <ArrowRight size={14} />
                            </Link>
                          </div>

                          {heroWatches.length > 1 && (
                            <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '2px' }}>
                              {heroWatches.map((_, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => handleDotClick(idx)}
                                  aria-label={`Go to slide ${idx + 1}`}
                                  style={{
                                    width: idx === safeHeroIndex ? '22px' : '6px',
                                    height: '6px',
                                    borderRadius: '3px',
                                    background: idx === safeHeroIndex ? '#FFFFFF' : 'rgba(255, 255, 255, 0.42)',
                                    border: 'none',
                                    padding: 0,
                                    cursor: 'pointer',
                                    transition: 'all 0.3s ease'
                                  }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Subtle Slideshow Timer Progress Bar */}
                      {heroWatches.length > 1 && currentHero && (
                        <div className="hero-progress-track" aria-hidden="true">
                          <div
                            key={`hero-progress-${currentHero.id || safeHeroIndex}-${safeHeroIndex}`}
                            className="hero-progress-fill"
                            style={{
                              animationDuration: `${HERO_SLIDE_DURATION_MS}ms`,
                              animationPlayState: isPaused ? 'paused' : 'running'
                            }}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* NEW ARRIVALS SECTION */}
      <section id="new-arrivals" style={{ padding: '56px 0' }}>
        <div className="container">
          <ScrollReveal animation="up">
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              marginBottom: '20px',
              gap: '16px'
            }}>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--maroon-primary)', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '6px' }}>
                  FRESH IN STOCK
                </div>
                <h2 className="font-serif" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  New Arrivals
                </h2>
              </div>

              {/* Controls & Link */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div className="mobile-slider-controls" style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => scrollContainer(highlightsScrollRef, 'left')}
                    className="btn btn-secondary"
                    style={{ width: '40px', height: '40px', padding: 0, borderRadius: '50%', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                    aria-label="Previous New Arrival"
                    title="Scroll left"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    onClick={() => scrollContainer(highlightsScrollRef, 'right')}
                    className="btn btn-secondary"
                    style={{ width: '40px', height: '40px', padding: 0, borderRadius: '50%', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                    aria-label="Next New Arrival"
                    title="Scroll right"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>

                <Link to="/collection" className="btn btn-outline-maroon" style={{ padding: '8px 18px', fontSize: '0.88rem' }}>
                  View Collection <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </ScrollReveal>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '60px 0' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                border: '3px solid rgba(127, 29, 29, 0.12)',
                borderTopColor: 'var(--maroon-primary)',
                animation: 'dialSpinFast 1s linear infinite'
              }} />
              <span style={{ fontSize: '0.9rem', color: 'var(--maroon-primary)', fontWeight: 600, letterSpacing: '0.5px' }}>
                Loading new arrivals...
              </span>
            </div>
          ) : newArrivals.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              No new arrivals currently listed.
            </div>
          ) : (
            <div
              ref={highlightsScrollRef}
              className="new-arrivals-grid-container"
            >
              {newArrivals.map((watch) => (
                <div
                  key={watch.id}
                  className="new-arrivals-grid-item"
                >
                  <WatchCard watch={watch} about={about} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* FEATURED TRANSACTIONS SECTION (HORIZONTAL SLIDER) */}
      <section style={{
        padding: '56px 0',
        background: '#FFFFFF',
        borderTop: '1px solid var(--border-subtle)',
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        <div className="container">
          <ScrollReveal animation="up">
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '24px',
              gap: '16px'
            }}>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--maroon-primary)', letterSpacing: '2.5px', textTransform: 'uppercase', marginBottom: '6px' }}>
                  WHY CHOOSE WATCH LAB CEBU
                </div>
                <h2 className="font-serif" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Recent Transactions
                </h2>
              </div>

              {/* Slider Controls & Link */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => scrollContainer(txScrollRef, 'left')}
                    className="btn btn-secondary"
                    style={{ width: '40px', height: '40px', padding: 0, borderRadius: '50%', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                    aria-label="Previous Transaction"
                    title="Scroll left"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    onClick={() => scrollContainer(txScrollRef, 'right')}
                    className="btn btn-secondary"
                    style={{ width: '40px', height: '40px', padding: 0, borderRadius: '50%', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                    aria-label="Next Transaction"
                    title="Scroll right"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>

                <Link to="/transactions" className="btn btn-outline-maroon" style={{ padding: '8px 18px', fontSize: '0.88rem' }}>
                  View All Transactions <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </ScrollReveal>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '60px 0' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                border: '3px solid rgba(127, 29, 29, 0.12)',
                borderTopColor: 'var(--maroon-primary)',
                animation: 'dialSpinFast 1s linear infinite'
              }} />
              <span style={{ fontSize: '0.9rem', color: 'var(--maroon-primary)', fontWeight: 600, letterSpacing: '0.5px' }}>
                Loading featured transactions...
              </span>
            </div>
          ) : featuredTransactions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              No transactions currently featured.
            </div>
          ) : (
            <div
              ref={txScrollRef}
              className="horizontal-watch-slider"
              style={{
                display: 'flex',
                gap: '20px',
                overflowX: 'auto',
                scrollSnapType: 'x mandatory',
                padding: '8px 4px 20px 4px',
                scrollBehavior: 'smooth',
                WebkitOverflowScrolling: 'touch'
              }}
            >
              {featuredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  style={{
                    flex: '0 0 280px',
                    minWidth: '280px',
                    maxWidth: '280px',
                    scrollSnapAlign: 'start'
                  }}
                >
                  <div
                    className="glass-card home-tx-card"
                    role="button"
                    tabIndex={0}
                    aria-label={`View transaction details for ${tx.title}`}
                    onClick={() => setSelectedTx(tx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTx(tx);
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
                    <div
                      className="home-tx-card-media"
                      style={{
                        position: 'relative',
                        width: '100%',
                        paddingTop: '115%',
                        background: '#140607',
                        overflow: 'hidden'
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
                      {(() => {
                        const categoryLabel = formatTxCategory(tx);
                        if (!categoryLabel) return null;
                        return (
                          <div style={{
                            position: 'absolute',
                            top: '12px',
                            right: '12px',
                            background: 'rgba(20, 6, 7, 0.76)',
                            backdropFilter: 'blur(8px)',
                            WebkitBackdropFilter: 'blur(8px)',
                            color: '#FFFFFF',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            letterSpacing: '0.5px',
                            textTransform: 'uppercase',
                            zIndex: 6
                          }}>
                            {categoryLabel}
                          </div>
                        );
                      })()}

                      <div style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        padding: '38px 14px 14px',
                        background: 'linear-gradient(to top, rgba(20, 4, 5, 0.9) 0%, rgba(20, 4, 5, 0.5) 55%, transparent 100%)',
                        color: '#FFFFFF',
                        zIndex: 6,
                        pointerEvents: 'none'
                      }}>
                        <h3 style={{
                          fontSize: '1.08rem',
                          fontWeight: 700,
                          lineHeight: '1.25',
                          margin: 0,
                          color: '#FFFFFF',
                          fontFamily: 'var(--font-serif)',
                          textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)'
                        }}>
                          {tx.title}
                        </h3>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <TransactionModal
        transaction={selectedTx}
        about={about}
        onClose={() => setSelectedTx(null)}
      />

      {/* Responsive Styles for Hero Featured Card, Desktop Grid View & Mobile Slider */}
      <style>{`
        .home-tx-card {
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1),
                      box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .home-tx-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 18px 36px rgba(127, 29, 29, 0.16);
        }
        .home-tx-card-media > .protected-image-container {
          transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .home-tx-card:hover .home-tx-card-media > .protected-image-container {
          transform: scale(1.04);
        }
        @media (prefers-reduced-motion: reduce) {
          .home-tx-card,
          .home-tx-card-media > .protected-image-container {
            transition: none !important;
          }
          .home-tx-card:hover,
          .home-tx-card:hover .home-tx-card-media > .protected-image-container {
            transform: none !important;
          }
        }
        .hero-split-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 36px;
          align-items: center;
        }

        .hero-featured-full {
          height: 400px;
          width: 100%;
          transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1),
                      box-shadow 0.45s cubic-bezier(0.16, 1, 0.3, 1),
                      border-color 0.45s ease;
          will-change: transform;
        }

        .hero-featured-photo-wrap {
          transition: transform 0.7s cubic-bezier(0.16, 1, 0.3, 1),
                      filter 0.45s ease;
          will-change: transform;
        }

        .hero-featured-full:hover {
          transform: translateY(-5px);
          border-color: rgba(255, 255, 255, 0.42) !important;
          box-shadow: 0 30px 72px rgba(0, 0, 0, 0.5), 0 0 28px rgba(153, 27, 27, 0.35) !important;
        }

        .hero-featured-full:hover .hero-featured-photo-wrap {
          transform: scale(1.05);
          filter: brightness(1.04);
        }

        .hero-view-details-link svg {
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .hero-featured-full:hover .hero-view-details-link,
        .hero-view-details-link:hover {
          color: #FFFFFF !important;
          text-decoration: underline !important;
          text-underline-offset: 4px;
        }

        .hero-featured-full:hover .hero-view-details-link svg,
        .hero-view-details-link:hover svg {
          transform: translateX(4px);
        }

        @media (prefers-reduced-motion: reduce) {
          .hero-featured-full,
          .hero-featured-photo-wrap,
          .hero-view-details-link svg {
            transition: none !important;
          }
          .hero-featured-full:hover,
          .hero-featured-full:hover .hero-featured-photo-wrap,
          .hero-featured-full:hover .hero-view-details-link svg,
          .hero-view-details-link:hover svg {
            transform: none !important;
          }
        }

        @media (max-width: 480px) {
          .hero-view-details-link {
            font-size: 0.78rem !important;
            gap: 4px !important;
          }
        }

        @media (min-width: 640px) {
          .hero-featured-full {
            height: 460px;
          }
        }

        @media (min-width: 980px) {
          .hero-split-grid {
            grid-template-columns: minmax(320px, 1fr) minmax(380px, 1fr);
            gap: 52px;
          }
        }

        @media (min-width: 768px) {
          .new-arrivals-grid-container {
            display: grid !important;
            grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)) !important;
            gap: 26px !important;
            overflow-x: visible !important;
            padding: 8px 0 !important;
          }
          .new-arrivals-grid-item {
            flex: none !important;
            min-width: 0 !important;
            max-width: none !important;
            width: 100% !important;
          }
          .mobile-slider-controls {
            display: none !important;
          }
          .mobile-swipe-hint {
            display: none !important;
          }
        }

        @media (max-width: 767px) {
          .new-arrivals-grid-container {
            display: flex !important;
            gap: 16px !important;
            overflow-x: auto !important;
            scroll-snap-type: x mandatory !important;
            padding: 8px 4px 20px 4px !important;
            scroll-behavior: smooth !important;
            -webkit-overflow-scrolling: touch !important;
          }
          .new-arrivals-grid-item {
            flex: 0 0 280px !important;
            min-width: 280px !important;
            max-width: 280px !important;
            scroll-snap-align: start !important;
          }
        }
      `}</style>
    </div>
  );
}
