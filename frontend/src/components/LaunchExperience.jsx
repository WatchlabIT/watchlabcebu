import React, { useEffect, useState, useMemo, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import WatchLabBrand from './WatchLabBrand';

const DEFAULT_LAUNCH_ISO = '2027-01-03T00:00:00+08:00';
const TICK_INDICES = Array.from({ length: 12 }, (_, i) => i);
const MINUTE_TICKS = Array.from({ length: 60 }, (_, i) => i);

function formatUnit(num) {
  return String(Math.max(0, num)).padStart(2, '0');
}

function getCountdownParts(remainingMs) {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export default function LaunchExperience({
  launch,
  serverTime,
  forcePreview = false,
  onPreviewDone,
  onUnlock
}) {
  const enabled = forcePreview || Boolean(launch?.enabled);
  const mode = forcePreview ? 'countdown_with_preview' : (launch?.mode || 'strict_lock');
  const launchMs = useMemo(() => {
    const parsed = Date.parse(launch?.launch_at || DEFAULT_LAUNCH_ISO);
    return Number.isFinite(parsed) ? parsed : Date.parse(DEFAULT_LAUNCH_ISO);
  }, [launch?.launch_at]);

  // Offset client clock with server_time so countdown matches real launch time
  const clockOffsetRef = useRef(0);
  useEffect(() => {
    if (serverTime) {
      const serverMs = Date.parse(serverTime);
      if (Number.isFinite(serverMs)) {
        clockOffsetRef.current = serverMs - Date.now();
      }
    }
  }, [serverTime]);

  const getNowMs = () => Date.now() + clockOffsetRef.current;

  const [nowMs, setNowMs] = useState(() => getNowMs());
  const [phase, setPhase] = useState('hidden'); // 'hidden' | 'countdown' | 'revealing'
  const revealTimerRef = useRef(null);
  const initRef = useRef(false);
  const baseManilaSecRef = useRef(null);

  const sessionKey = `wl_launch_seen_${launch?.launch_at || DEFAULT_LAUNCH_ISO}`;

  // Decide initial overlay phase
  useEffect(() => {
    if (!enabled) {
      setPhase('hidden');
      return;
    }

    if (forcePreview) {
      initRef.current = true;
      setNowMs(getNowMs());
      setPhase(getNowMs() < launchMs ? 'countdown' : 'revealing');
      return;
    }

    if (initRef.current) return;
    initRef.current = true;

    let seen = false;
    try {
      seen = sessionStorage.getItem(sessionKey) === '1';
    } catch {
      seen = false;
    }

    const current = getNowMs();
    setNowMs(current);
    const isBeforeLaunch = current < launchMs;

    if (mode === 'reveal_only') {
      if (!seen && launch?.show_opening_effect !== false) {
        setPhase('revealing');
      } else {
        setPhase('hidden');
      }
      return;
    }

    if (isBeforeLaunch) {
      if (mode === 'strict_lock' || !seen) {
        setPhase('countdown');
      } else {
        setPhase('hidden');
      }
      return;
    }

    // At or after launch timestamp: play one-time timepiece opening reveal
    if (!seen && launch?.show_opening_effect !== false) {
      setPhase('revealing');
    } else {
      setPhase('hidden');
    }
  }, [enabled, forcePreview, launchMs, mode, launch?.show_opening_effect, sessionKey]);

  // Wall-clock aligned 1-second tick so digital countdown & analog hands tick together in sync
  useEffect(() => {
    if (phase !== 'countdown') return;
    let timerId = null;
    let cancelled = false;

    const scheduleNextTick = () => {
      const current = getNowMs();
      const delayMs = Math.max(25, 1000 - (current % 1000) + 12);
      timerId = setTimeout(() => {
        if (cancelled) return;
        const nextNow = getNowMs();
        setNowMs(nextNow);
        if (nextNow >= launchMs && !forcePreview) {
          setPhase('revealing');
          return;
        }
        scheduleNextTick();
      }, delayMs);
    };

    scheduleNextTick();
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [phase, launchMs, forcePreview]);

  // Auto-finish the opening reveal animation
  useEffect(() => {
    if (phase !== 'revealing') return;
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      if (!forcePreview) {
        try {
          sessionStorage.setItem(sessionKey, '1');
        } catch {
          // Ignore storage errors
        }
      }
      setPhase('hidden');
      if (onPreviewDone) onPreviewDone();
      if (onUnlock) onUnlock();
    }, 2600);
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [phase, forcePreview, sessionKey, onPreviewDone, onUnlock]);

  const handleEnterPreview = () => {
    if (phase === 'revealing') return;
    setPhase('revealing');
  };

  if (!enabled || phase === 'hidden') return null;

  const remainingMs = Math.max(0, launchMs - nowMs);
  const { days, hours, minutes, seconds } = getCountdownParts(remainingMs);
  const headline = launch?.headline || 'Opening January 3, 2027';
  const subtitle =
    launch?.subtitle ||
    'Our curated showroom is almost here. Authentic timepieces, selected for everyday wear in Cebu.';

  // True Cebu (UTC+8) analog clock synced to server_time with monotonic clockwise rotation
  // (prevents 354deg backward snap at :00 and keeps analog hands & countdown ticks in lockstep)
  const currentManilaSec = Math.floor(nowMs / 1000) + 8 * 3600;
  if (baseManilaSecRef.current === null) {
    baseManilaSecRef.current = currentManilaSec;
  }
  const baseManilaSec = baseManilaSecRef.current;
  const elapsedSec = Math.max(0, currentManilaSec - baseManilaSec);
  const baseDaySec = ((baseManilaSec % 86400) + 86400) % 86400;
  const baseSec = baseDaySec % 60;
  const baseMin = (baseDaySec / 60) % 60;
  const baseHour = (baseDaySec / 3600) % 12;

  const secDeg = (baseSec + elapsedSec) * 6;
  const minDeg = (baseMin + elapsedSec / 60) * 6;
  const hourDeg = (baseHour + elapsedSec / 3600) * 30;
  const nextTwelve = (deg) => deg + ((360 - (deg % 360)) % 360);

  const isRevealing = phase === 'revealing';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Lab Cebu Launch"
      className={`wl-launch-overlay ${isRevealing ? 'is-revealing' : ''}`}
    >
      {/* Ambient sunburst & concentric horological rings */}
      <div className="wl-launch-bg-glow" aria-hidden="true" />
      <div className="wl-launch-outer-ring" aria-hidden="true" />
      <div className="wl-launch-inner-ring" aria-hidden="true" />

      <div className="wl-launch-content">
        <div className="wl-launch-logo">
          <WatchLabBrand height={40} />
        </div>

        {/* Animated Timepiece Dial */}
        <div className={`wl-dial-wrap ${isRevealing ? 'is-aligning' : ''}`} aria-hidden="true">
          <div className="wl-dial-bezel">
            <div className="wl-dial-face">
              {/* 60 subtle minute ticks */}
              {MINUTE_TICKS.map((m) => (
                <span
                  key={`m-${m}`}
                  className={m % 5 === 0 ? 'wl-dial-tick is-hour' : 'wl-dial-tick'}
                  style={{ transform: `rotate(${m * 6}deg)` }}
                />
              ))}

              {/* Subtle 12/3/6/9 indices */}
              {TICK_INDICES.filter((t) => t % 3 === 0).map((t) => (
                <span
                  key={`i-${t}`}
                  className="wl-dial-index"
                  style={{ transform: `rotate(${t * 30}deg)` }}
                />
              ))}

              {/* Hands */}
              <div
                className="wl-hand wl-hand-hour"
                style={{ transform: `translateX(-50%) rotate(${isRevealing ? nextTwelve(hourDeg) : hourDeg}deg)` }}
              />
              <div
                className="wl-hand wl-hand-minute"
                style={{ transform: `translateX(-50%) rotate(${isRevealing ? nextTwelve(minDeg) : minDeg}deg)` }}
              />
              <div
                className="wl-hand wl-hand-second"
                style={{ transform: `translateX(-50%) rotate(${isRevealing ? nextTwelve(secDeg) : secDeg}deg)` }}
              />
              <div className="wl-hand-cap" />
            </div>
          </div>
          <div className="wl-dial-pulse-ring" />
        </div>

        {isRevealing ? (
          <div className="wl-reveal-banner">
            <div className="wl-launch-eyebrow">Watch Lab Cebu</div>
            <h1 className="font-serif wl-launch-title" style={{ marginBottom: 0 }}>
              Welcome to the Showroom
            </h1>
          </div>
        ) : (
          <>
            <div className="wl-launch-eyebrow">Grand Launch</div>
            <h1 className="font-serif wl-launch-title">{headline}</h1>
            <p className="wl-launch-subtitle">{subtitle}</p>

            {/* Countdown Grid */}
            <div className="wl-countdown-grid" aria-live="off">
              {[
                { label: 'Days', value: formatUnit(days) },
                { label: 'Hours', value: formatUnit(hours) },
                { label: 'Minutes', value: formatUnit(minutes) },
                { label: 'Seconds', value: formatUnit(seconds) }
              ].map((item) => (
                <div key={item.label} className="wl-countdown-cell">
                  <div className="wl-countdown-num">{item.value}</div>
                  <div className="wl-countdown-label">{item.label}</div>
                </div>
              ))}
            </div>

            {mode === 'countdown_with_preview' && (
              <button
                type="button"
                onClick={handleEnterPreview}
                className="wl-launch-cta"
              >
                <span>Enter Showroom</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      <style>{`
        .wl-launch-overlay {
          position: fixed;
          inset: 0;
          z-index: 99999;
          background: radial-gradient(circle at 50% 34%, #6D1216 0%, #3B0709 50%, #160203 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 28px 20px;
          overflow-y: auto;
          overflow-x: hidden;
          color: #FFFFFF;
          opacity: 1;
          clip-path: circle(150% at 50% 50%);
          transition: opacity 0.85s cubic-bezier(0.16, 1, 0.3, 1),
                      clip-path 1.05s cubic-bezier(0.7, 0, 0.2, 1);
        }

        .wl-launch-overlay.is-revealing {
          animation: wlLaunchCurtainOut 2.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          pointer-events: none;
        }

        @keyframes wlLaunchCurtainOut {
          0% {
            opacity: 1;
            transform: scale(1);
          }
          58% {
            opacity: 1;
            transform: scale(1.02);
          }
          100% {
            opacity: 0;
            transform: scale(1.08);
          }
        }

        .wl-launch-bg-glow {
          position: fixed;
          width: min(760px, 120vw);
          height: min(760px, 120vw);
          border-radius: 50%;
          background: radial-gradient(circle, rgba(245, 208, 138, 0.14) 0%, rgba(153, 27, 27, 0.18) 38%, transparent 72%);
          pointer-events: none;
        }

        .wl-launch-outer-ring {
          position: fixed;
          width: min(680px, 112vw);
          height: min(680px, 112vw);
          border-radius: 50%;
          border: 1px dashed rgba(245, 208, 138, 0.16);
          animation: dialSpinSlow 90s linear infinite;
          pointer-events: none;
        }

        .wl-launch-inner-ring {
          position: fixed;
          width: min(500px, 88vw);
          height: min(500px, 88vw);
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.08);
          pointer-events: none;
        }

        .wl-launch-content {
          position: relative;
          z-index: 2;
          max-width: 580px;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 16px;
        }

        .wl-launch-logo {
          margin-bottom: 4px;
        }

        .wl-dial-wrap {
          position: relative;
          width: 154px;
          height: 154px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 4px 0 8px;
        }

        .wl-dial-bezel {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          padding: 7px;
          background: linear-gradient(145deg, rgba(245, 208, 138, 0.85) 0%, rgba(180, 120, 42, 0.55) 48%, rgba(255, 232, 182, 0.7) 100%);
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.52), 0 0 32px rgba(245, 208, 138, 0.18);
        }

        .wl-dial-face {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          background: radial-gradient(circle at 50% 35%, #5C0E12 0%, #2B0406 72%, #180203 100%);
          box-shadow: inset 0 4px 18px rgba(0, 0, 0, 0.65);
          overflow: hidden;
        }

        .wl-dial-tick {
          position: absolute;
          top: 5px;
          left: 50%;
          width: 1px;
          height: 5px;
          background: rgba(255, 255, 255, 0.25);
          transform-origin: center 65px;
          margin-left: -0.5px;
        }

        .wl-dial-tick.is-hour {
          width: 2px;
          height: 9px;
          margin-left: -1px;
          background: rgba(245, 208, 138, 0.9);
        }

        .wl-dial-index {
          position: absolute;
          top: 8px;
          left: 50%;
          width: 4px;
          height: 12px;
          margin-left: -2px;
          border-radius: 2px;
          background: #FDE68A;
          box-shadow: 0 0 6px rgba(245, 208, 138, 0.5);
          transform-origin: center 62px;
        }

        .wl-hand {
          position: absolute;
          bottom: 50%;
          left: 50%;
          transform-origin: bottom center;
          border-radius: 4px;
          transition: transform 0.25s linear;
          will-change: transform;
        }

        .wl-hand-hour {
          width: 4px;
          height: 34px;
          background: #FFFFFF;
          z-index: 3;
        }

        .wl-hand-minute {
          width: 3px;
          height: 49px;
          background: #FDE68A;
          z-index: 4;
        }

        .wl-hand-second {
          width: 1.5px;
          height: 54px;
          background: #EF4444;
          z-index: 5;
          transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .wl-dial-wrap.is-aligning .wl-hand {
          transition: transform 0.9s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .wl-hand-cap {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #FDE68A;
          border: 2px solid #2B0406;
          transform: translate(-50%, -50%);
          z-index: 6;
        }

        .wl-dial-pulse-ring {
          position: absolute;
          inset: -12px;
          border-radius: 50%;
          border: 1.5px solid rgba(245, 208, 138, 0.45);
          opacity: 0;
          pointer-events: none;
        }

        .wl-dial-wrap.is-aligning .wl-dial-pulse-ring {
          animation: wlDialBurst 1.4s ease-out forwards;
        }

        @keyframes wlDialBurst {
          0% {
            opacity: 0.9;
            transform: scale(0.92);
          }
          100% {
            opacity: 0;
            transform: scale(2.1);
          }
        }

        .wl-launch-eyebrow {
          font-size: 0.74rem;
          font-weight: 800;
          letter-spacing: 3px;
          text-transform: uppercase;
          color: #F5D08A;
        }

        .wl-launch-title {
          font-size: clamp(2rem, 5.2vw, 3rem);
          font-weight: 800;
          line-height: 1.12;
          margin: 0;
          color: #FFFFFF;
          letter-spacing: -0.02em;
        }

        .wl-launch-subtitle {
          font-size: 1rem;
          line-height: 1.65;
          color: rgba(255, 255, 255, 0.82);
          max-width: 480px;
          margin: 0;
        }

        .wl-countdown-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(66px, 96px));
          gap: 12px;
          margin-top: 10px;
        }

        .wl-countdown-cell {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(245, 208, 138, 0.28);
          border-radius: 16px;
          padding: 14px 8px 12px;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          box-shadow: 0 12px 26px rgba(0, 0, 0, 0.26);
        }

        .wl-countdown-num {
          font-size: clamp(1.5rem, 4vw, 2.25rem);
          font-weight: 800;
          color: #FFFFFF;
          font-variant-numeric: tabular-nums;
          line-height: 1.05;
        }

        .wl-countdown-label {
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          color: rgba(245, 208, 138, 0.86);
          margin-top: 6px;
        }

        .wl-launch-cta {
          margin-top: 14px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 13px 28px;
          border-radius: 999px;
          border: 1px solid rgba(245, 208, 138, 0.65);
          background: rgba(255, 255, 255, 0.12);
          color: #FFFFFF;
          font-size: 0.94rem;
          font-weight: 700;
          letter-spacing: 0.02em;
          cursor: pointer;
          backdrop-filter: blur(8px);
          transition: transform 0.25s ease, background 0.25s ease, box-shadow 0.25s ease;
        }

        .wl-launch-cta:hover {
          background: #FFFFFF;
          color: #3B0709;
          transform: translateY(-2px);
          box-shadow: 0 14px 32px rgba(0, 0, 0, 0.35);
        }

        .wl-reveal-banner {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          animation: heroTextFadeUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        @media (max-width: 480px) {
          .wl-countdown-grid {
            gap: 8px;
            grid-template-columns: repeat(4, minmax(60px, 1fr));
            width: 100%;
          }
          .wl-countdown-cell {
            padding: 12px 4px 10px;
            border-radius: 12px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .wl-launch-outer-ring,
          .wl-launch-overlay.is-revealing,
          .wl-dial-wrap.is-aligning .wl-dial-pulse-ring {
            animation-duration: 0.01ms !important;
          }
        }
      `}</style>
    </div>
  );
}
