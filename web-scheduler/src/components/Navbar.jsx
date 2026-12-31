import { useEffect, useRef, useState } from 'react';
import sitLogoDark from '../assets/sit-logo-dark.png';
import { SUPPORTED_LANGUAGES } from '../config/i18n';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import { checkBackendHealth, subscribeBackendStatus } from '../services/apiClient';
import { USER_ROLES } from '../utils/authSecurity';
import { formatClockWithSeconds } from '../utils/timeUtils';
import './Navbar.css';

function SitRhythmicGridBg() {
  return (
    <svg
      className="site-header__network"
      viewBox="0 0 360 120"
      fill="none"
      preserveAspectRatio="xMinYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="sit-header-grid-pattern"
          width="60"
          height="60"
          patternUnits="userSpaceOnUse"
        >
          <path d="M60 0H0V60" stroke="#8AC4C7" strokeWidth="0.6" strokeOpacity="0.16" />
          <circle cx="0" cy="0" r="26" stroke="#CFDFDC" strokeWidth="0.7" strokeOpacity="0.13" />
          <circle cx="60" cy="0" r="26" stroke="#CFDFDC" strokeWidth="0.7" strokeOpacity="0.13" />
          <circle cx="0" cy="60" r="26" stroke="#CFDFDC" strokeWidth="0.7" strokeOpacity="0.13" />
          <circle cx="60" cy="60" r="26" stroke="#CFDFDC" strokeWidth="0.7" strokeOpacity="0.13" />
          <path
            d="M30 22 Q31.5 28.5 38 30 Q31.5 31.5 30 38 Q28.5 31.5 22 30 Q28.5 28.5 30 22 Z"
            stroke="#8AC4C7"
            strokeWidth="0.65"
            strokeOpacity="0.18"
          />
        </pattern>
      </defs>
      <rect width="360" height="120" fill="url(#sit-header-grid-pattern)" />
    </svg>
  );
}

function InfoCircleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 11v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="7.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 7.5v4.75l3.25 2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Navbar({
  tabs,
  activeTab,
  onSelectTab,
  effectiveNow,
  clockOffsetMs,
  onOpenPolicyModal,
  currentUser,
  onSignOut,
  onOpenAuth,
  lang = 'EN',
  onChangeLang,
  copy,
}) {
  const tabRefs = useRef([]);
  const [backendStatus, setBackendStatus] = useState({ connected: false, checking: true });

  useEffect(() => {
    const unsub = subscribeBackendStatus(setBackendStatus);
    checkBackendHealth();
    return unsub;
  }, []);

  const isGuest = currentUser?.role === USER_ROLES.GUEST;
  const offsetMin = Math.round((Number(clockOffsetMs) || 0) / 60000);

  const handleTabKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      onSelectTab(tabs[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <header className="site-header">
      <SitRhythmicGridBg />

      <div className="container site-header__inner">
        <div className="site-header__brand">
          <img
            src={sitLogoDark}
            alt="Shaggar Institute of Technology logo"
            className="site-header__logo"
            width="46"
            height="37"
          />
          <div className="site-header__brand-text">
            <h1 className="site-header__title">
              <span className="site-header__title-top">
                {LIBRARY_POLICY.systemShortName}{' '}
                <span className="site-header__title-divider" aria-hidden="true">
                  |
                </span>{' '}
                {copy?.stampTitle || LIBRARY_POLICY.officialLibraryTitles.EN}
              </span>
              <span className="site-header__title-bottom">
                {LIBRARY_POLICY.institutionName} ({LIBRARY_POLICY.courseCode})
              </span>
            </h1>
          </div>
        </div>

        <nav aria-label="Primary dashboard views" className="nav-tabs-wrapper">
          <div role="tablist" aria-label="AegisLab sections" className="nav-tablist">
            {tabs.map((tab, index) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  className={`nav-tab ${isSelected ? 'nav-tab--active' : ''}`}
                  onClick={() => onSelectTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="site-header__utilities">
          <div
            className={`header-backend-pill ${
              backendStatus.connected
                ? 'header-backend-pill--online'
                : 'header-backend-pill--offline'
            }`}
            title="Java JDK HttpServer status on http://localhost:8080"
          >
            <span className="header-backend-pill__dot" aria-hidden="true">
              {backendStatus.connected ? '●' : '○'}
            </span>
            <span>
              Backend: Java JDK Server (localhost:8080){' '}
              {backendStatus.connected ? 'Connected' : 'Offline'}
            </span>
          </div>

          <div
            className="header-clock-pill mono"
            aria-label="Current system clock"
            title={offsetMin > 0 ? `Simulated clock offset: +${offsetMin} min` : 'Live clock'}
          >
            <ClockIcon />
            <span>{formatClockWithSeconds(effectiveNow)}</span>
            {offsetMin > 0 && <span className="header-clock-pill__offset">+{offsetMin}m</span>}
          </div>

          <label htmlFor="header-lang-select" className="sr-only">
            Select display language
          </label>
          <select
            id="header-lang-select"
            className="header-lang-select"
            value={lang}
            onChange={(e) => onChangeLang?.(e.target.value)}
            aria-label="Language selector (English, Afaan Oromoo, Amharic)"
          >
            {SUPPORTED_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.shortLabel} · {item.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="header-utility-btn"
            onClick={onOpenPolicyModal}
            aria-label="Open Approved Policy and About AegisLab modal"
          >
            <InfoCircleIcon />
            <span className="header-utility-btn__label">{copy?.policyBtn || 'Policy'}</span>
          </button>

          {isGuest ? (
            <div className="header-guest-auth">
              <button
                type="button"
                className="header-auth-btn"
                onClick={() => (onOpenAuth ? onOpenAuth('signin') : onSignOut())}
              >
                Log In
              </button>
              <button
                type="button"
                className="header-auth-btn header-auth-btn--accent"
                onClick={() => (onOpenAuth ? onOpenAuth('register') : onSignOut())}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="header-signout-btn"
              onClick={onSignOut}
              aria-label={`Sign out ${currentUser?.studentId || ''}`}
            >
              <span className="header-signout-btn__badge">
                {copy?.signOut || 'SIGN OUT'}
              </span>
              <span className="header-signout-btn__role">
                {`${currentUser?.fullName || currentUser?.roleLabel || 'User'} · ${currentUser?.roleLabel || ''}`}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
