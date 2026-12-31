import { useEffect, useRef, useState } from 'react';
import sitLogoDark from '../assets/sit-logo-dark.png';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  ROLE_SELECT_OPTIONS,
  USER_ROLES,
  detectRoleFromId,
  registerUser,
  signInRegisteredUser,
} from '../utils/authSecurity';
import './LoginPage.css';

const LANGUAGE_LABELS = {
  EN: { code: 'EN', fullName: 'English', heading: 'LOGIN:' },
  AM: { code: 'AM', fullName: 'አማርኛ', heading: 'LOGIN:' },
  OM: { code: 'OM', fullName: 'Afaan Oromoo', heading: 'LOGIN:' },
};

const SIT_ROLE_PREFIXES = [
  { prefix: 'SIT-ST-', label: 'Student', role: USER_ROLES.STUDENT },
  { prefix: 'SIT-FC-', label: 'Faculty', role: USER_ROLES.FACULTY },
  { prefix: 'SIT-LB-', label: 'Librarian', role: USER_ROLES.COORDINATOR },
];

function isPrefixEligible(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!normalized) return true;
  return SIT_ROLE_PREFIXES.some((item) => item.prefix.startsWith(normalized));
}

function GlobeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <ellipse cx="12" cy="12" rx="4" ry="9" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 9h17M3.5 15h17" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

function SitGeometricBrandArtwork() {
  return (
    <svg
      className="login-artwork__svg"
      viewBox="0 0 600 600"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="sit-brand-star-circles-grid"
          width="150"
          height="150"
          patternUnits="userSpaceOnUse"
        >
          <path d="M150 0H0V150" stroke="#8AC4C7" strokeWidth="0.9" strokeOpacity="0.24" />
          <circle cx="0" cy="0" r="66" stroke="#CFDFDC" strokeWidth="1" strokeOpacity="0.2" />
          <circle cx="150" cy="0" r="66" stroke="#CFDFDC" strokeWidth="1" strokeOpacity="0.2" />
          <circle cx="0" cy="150" r="66" stroke="#CFDFDC" strokeWidth="1" strokeOpacity="0.2" />
          <circle cx="150" cy="150" r="66" stroke="#CFDFDC" strokeWidth="1" strokeOpacity="0.2" />
          <path
            d="M75 56 Q78.5 71.5 94 75 Q78.5 78.5 75 94 Q71.5 78.5 56 75 Q71.5 71.5 75 56 Z"
            fill="#8AC4C7"
            fillOpacity="0.14"
            stroke="#CFDFDC"
            strokeWidth="0.9"
            strokeOpacity="0.3"
          />
        </pattern>
      </defs>
      <rect width="600" height="600" fill="url(#sit-brand-star-circles-grid)" />
    </svg>
  );
}

const SUPPORTS_TEXT_SECURITY =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export default function LoginPage({
  lang = 'EN',
  onChangeLang,
  initialScreen = 'choice',
  initialAuthMode = 'signin',
  onLoginSuccess,
  onGuestContinue,
}) {
  const [localLang, setLocalLang] = useState(lang);
  const activeLang = onChangeLang ? lang : localLang;
  const [loginScreen, setLoginScreen] = useState(initialScreen); // 'choice' | 'credentials'
  const [authMode, setAuthMode] = useState(initialAuthMode); // 'signin' | 'register'

  // Shared / Sign In fields (always start completely empty)
  const [sitId, setSitId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration-only fields
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState(USER_ROLES.STUDENT);

  // Feedback banners
  const [authError, setAuthError] = useState('');
  const [authErrorCode, setAuthErrorCode] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [prefixOpen, setPrefixOpen] = useState(false);
  const [liveMessage, setLiveMessage] = useState(
    `${LIBRARY_POLICY.systemShortName} (${LIBRARY_POLICY.roomZone}) login page ready.`,
  );

  const sitIdInputRef = useRef(null);
  const fullNameInputRef = useRef(null);
  const idPopoverWrapRef = useRef(null);
  const memberTriggerRef = useRef(null);
  const activeCopy = LANGUAGE_LABELS[activeLang] || LANGUAGE_LABELS.EN;

  // Close floating prefix popover on outside click or Escape
  useEffect(() => {
    if (!prefixOpen) return undefined;

    const handleMouseDown = (event) => {
      if (idPopoverWrapRef.current && !idPopoverWrapRef.current.contains(event.target)) {
        setPrefixOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPrefixOpen(false);
        sitIdInputRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [prefixOpen]);

  const handleLanguageChange = (nextLang) => {
    if (onChangeLang) {
      onChangeLang(nextLang);
    } else {
      setLocalLang(nextLang);
    }
    const meta = LANGUAGE_LABELS[nextLang] || LANGUAGE_LABELS.EN;
    setLiveMessage(`Language changed to ${meta.fullName} (${meta.code}).`);
  };

  const resetFeedback = () => {
    setAuthError('');
    setAuthErrorCode('');
    setSuccessNotice('');
  };

  const handleOpenCredentialsScreen = (initialMode = 'signin') => {
    setLoginScreen('credentials');
    setAuthMode(initialMode);
    setSitId('');
    setPassword('');
    setFullName('');
    setRole(USER_ROLES.STUDENT);
    resetFeedback();
    setPrefixOpen(false);
    setLiveMessage(
      initialMode === 'register'
        ? 'Opened Create Account screen.'
        : 'Opened SIT Log In screen.',
    );
    window.requestAnimationFrame(() => {
      if (initialMode === 'register') {
        fullNameInputRef.current?.focus();
      } else {
        sitIdInputRef.current?.focus();
      }
    });
  };

  const handleBackToChoices = () => {
    setLoginScreen('choice');
    setAuthMode('signin');
    setSitId('');
    setPassword('');
    setFullName('');
    resetFeedback();
    setPrefixOpen(false);
    setLiveMessage('Returned to login selection screen.');
    window.requestAnimationFrame(() => {
      memberTriggerRef.current?.focus();
    });
  };

  const handleSwitchMode = (nextMode, { preserveId = false, clearSuccess = true } = {}) => {
    setAuthMode(nextMode);
    setAuthError('');
    setAuthErrorCode('');
    if (clearSuccess) setSuccessNotice('');
    setPassword('');
    setShowPassword(false);
    setPrefixOpen(false);
    if (!preserveId) {
      setSitId('');
    }
    setLiveMessage(
      nextMode === 'register'
        ? 'Switched to Create Account.'
        : 'Switched to Log In.',
    );
    window.requestAnimationFrame(() => {
      if (nextMode === 'register') {
        fullNameInputRef.current?.focus();
      } else {
        sitIdInputRef.current?.focus();
      }
    });
  };

  const handleSelectRolePrefix = (item) => {
    setSitId(item.prefix);
    setRole(item.role);
    setAuthError('');
    setAuthErrorCode('');
    setPrefixOpen(false);
    setLiveMessage(`Inserted ${item.prefix} (${item.label}) prefix into SIT ID.`);
    window.requestAnimationFrame(() => {
      const inputEl = sitIdInputRef.current;
      if (inputEl) {
        inputEl.focus();
        const len = item.prefix.length;
        inputEl.setSelectionRange(len, len);
      }
    });
  };

  const handleSitIdChange = (nextVal) => {
    setSitId(nextVal);
    setAuthError('');
    setAuthErrorCode('');
    if (authMode === 'register') {
      const upper = nextVal.trim().toUpperCase();
      if (upper.startsWith('SIT-LB-') || upper.startsWith('SIT-FC-') || upper.startsWith('SIT-ST-')) {
        setRole(detectRoleFromId(upper));
      }
    }
    if (!isPrefixEligible(nextVal)) {
      setPrefixOpen(false);
    }
  };

  const handleSignInSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSuccessNotice('');
    setSubmitting(true);
    const result = await signInRegisteredUser({ sitId, password });
    setSubmitting(false);
    if (!result.ok) {
      setAuthError(result.error);
      setAuthErrorCode(result.code || '');
      return;
    }

    setAuthError('');
    setAuthErrorCode('');
    onLoginSuccess({
      studentId: result.user.id,
      fullName: result.user.fullName,
      role: result.user.role,
    });
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSuccessNotice('');
    setSubmitting(true);
    const result = await registerUser({
      fullName,
      sitId,
      role,
      password,
    });
    setSubmitting(false);

    if (!result.ok) {
      setAuthError(result.error);
      setAuthErrorCode(result.code || '');
      return;
    }

    // Account persisted in Java FileDataStore: switch to Log In tab with green message
    setAuthMode('signin');
    setAuthError('');
    setAuthErrorCode('');
    setSitId(result.user.id);
    setPassword('');
    setFullName('');
    setShowPassword(false);
    setSuccessNotice('Account created! Now log in.');
    setLiveMessage('Account created! Now log in.');
  };

  const renderSitIdField = (placeholderText) => (
    <div
      className="login-inline-field"
      ref={idPopoverWrapRef}
      onBlur={(e) => {
        if (!idPopoverWrapRef.current?.contains(e.relatedTarget)) {
          setPrefixOpen(false);
        }
      }}
    >
      <label htmlFor="member-code-field" className="login-inline-label">
        SIT ID / Username <span aria-hidden="true">*</span>
      </label>
      <div className="login-id-popover-anchor">
        <input
          ref={sitIdInputRef}
          id="member-code-field"
          name="prefix_lookup_entry"
          type="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-autocomplete="list"
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-protonpass-ignore="true"
          data-form-type="other"
          className="login-inline-input mono"
          value={sitId}
          onFocus={() => {
            if (isPrefixEligible(sitId)) {
              setPrefixOpen(true);
            }
          }}
          onClick={() => {
            if (isPrefixEligible(sitId)) {
              setPrefixOpen(true);
            }
          }}
          onChange={(e) => handleSitIdChange(e.target.value)}
          placeholder={placeholderText}
          aria-required="true"
          aria-invalid={Boolean(authError && !sitId.trim())}
          aria-expanded={prefixOpen}
          aria-controls={prefixOpen ? 'sit-id-prefix-popover' : undefined}
        />

        {prefixOpen && (
          <div
            id="sit-id-prefix-popover"
            className="login-prefix-popover"
            role="listbox"
            aria-label="SIT institutional role prefixes"
          >
            {SIT_ROLE_PREFIXES.map((item) => (
              <button
                key={item.prefix}
                type="button"
                role="option"
                aria-selected={sitId.trim().toUpperCase() === item.prefix}
                className="login-prefix-option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectRolePrefix(item)}
              >
                <span className="login-prefix-option__code mono">{item.prefix}</span>
                <span className="login-prefix-option__label">({item.label})</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="login-page">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>

      {/* Top Deep-Teal Utility Header Bar */}
      <header className="login-topbar">
        <div className="login-topbar__inner">
          <div className="login-topbar__brand">
            <img
              src={sitLogoDark}
              alt="Shaggar Institute of Technology logo"
              className="login-topbar__logo"
              width="46"
              height="37"
            />
            <span className="login-topbar__wordmark">
              {LIBRARY_POLICY.officialLibraryTitles[activeLang] || 'SIT Library'}
            </span>
          </div>

          <div className="login-topbar__actions">
            <div className="login-topbar__auth-btns">
              <button
                type="button"
                className={`login-top-btn ${
                  loginScreen === 'credentials' && authMode === 'signin'
                    ? 'login-top-btn--active'
                    : ''
                }`}
                onClick={() => handleOpenCredentialsScreen('signin')}
              >
                Log In
              </button>
              <button
                type="button"
                className={`login-top-btn login-top-btn--accent ${
                  loginScreen === 'credentials' && authMode === 'register'
                    ? 'login-top-btn--active'
                    : ''
                }`}
                onClick={() => handleOpenCredentialsScreen('register')}
              >
                Sign Up
              </button>
            </div>

            <div className="login-topbar__lang">
              <GlobeIcon />
              <label htmlFor="login-language-select" className="sr-only">
                Select display language
              </label>
              <select
                id="login-language-select"
                className="login-lang-select"
                value={activeLang}
                onChange={(e) => handleLanguageChange(e.target.value)}
              >
                <option value="EN">EN</option>
                <option value="AM">AM · አማርኛ</option>
                <option value="OM">OM · Afaan Oromoo</option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Responsive Split-Screen (Desktop 50/50) / Stacked Banner-First (Mobile) */}
      <main id="main-content" tabIndex={-1} className="login-split">
        <section className="login-left" aria-labelledby="login-heading">
          <div className="login-left__box">
            {loginScreen === 'choice' ? (
              <>
                <h1 id="login-heading" className="login-title">
                  {activeCopy.heading}
                </h1>

                <div className="login-buttons-stack">
                  <button
                    ref={memberTriggerRef}
                    type="button"
                    className="login-option-btn"
                    onClick={() => handleOpenCredentialsScreen('signin')}
                  >
                    <span>SIT STUDENTS, FACULTY &amp; STAFF</span>
                  </button>

                  <button
                    type="button"
                    className="login-option-btn login-option-btn--create"
                    onClick={() => handleOpenCredentialsScreen('register')}
                  >
                    <span>SIGN UP — CREATE NEW ACCOUNT (FIRST-TIME USERS)</span>
                  </button>

                  <button
                    type="button"
                    className="login-option-btn"
                    aria-label={`All other users and guests — open ${LIBRARY_POLICY.inventory.totalWorkstations}-PC schedule in read-only guest mode`}
                    onClick={onGuestContinue}
                  >
                    <span>ALL OTHER USERS &amp; GUESTS</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="login-credentials-screen">
                <div className="login-credentials-top">
                  <button
                    type="button"
                    className="login-back-btn"
                    onClick={handleBackToChoices}
                  >
                    &larr; Back
                  </button>
                </div>

                <h1 id="login-heading" className="login-title login-title--sub">
                  {authMode === 'register' ? 'SIGN UP' : 'LOG IN'}
                </h1>

                {/* Mode Switcher Tabs: Log In vs Sign Up */}
                <div
                  className="login-mode-tabs"
                  role="tablist"
                  aria-label="Account mode"
                >
                  <button
                    type="button"
                    role="tab"
                    id="auth-tab-signin"
                    aria-selected={authMode === 'signin'}
                    className={`login-mode-tab ${
                      authMode === 'signin' ? 'login-mode-tab--active' : ''
                    }`}
                    onClick={() => handleSwitchMode('signin')}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="auth-tab-register"
                    aria-selected={authMode === 'register'}
                    className={`login-mode-tab ${
                      authMode === 'register' ? 'login-mode-tab--active' : ''
                    }`}
                    onClick={() => handleSwitchMode('register', { preserveId: Boolean(sitId) })}
                  >
                    Sign Up
                  </button>
                </div>

                {successNotice && (
                  <div className="login-success-banner" role="status" aria-live="polite">
                    {successNotice}
                  </div>
                )}

                {authError && (
                  <div
                    id="login-auth-alert"
                    className="login-inline-error"
                    role="alert"
                    aria-live="assertive"
                  >
                    <span>{authError}</span>
                    {authErrorCode === 'NOT_FOUND' && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="login-error-link"
                          onClick={() =>
                            handleSwitchMode('register', { preserveId: true })
                          }
                        >
                          Sign Up &rarr;
                        </button>
                      </>
                    )}
                    {authErrorCode === 'ALREADY_EXISTS' && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="login-error-link"
                          onClick={() =>
                            handleSwitchMode('signin', { preserveId: true })
                          }
                        >
                          Go to Log In &rarr;
                        </button>
                      </>
                    )}
                  </div>
                )}

                {authMode === 'signin' ? (
                  <form
                    className="login-form-inner"
                    onSubmit={handleSignInSubmit}
                    autoComplete="off"
                    noValidate
                  >
                    {renderSitIdField('Enter your SIT ID / Username')}

                    <div className="login-inline-field">
                      <label htmlFor="sit-password" className="login-inline-label">
                        Password <span aria-hidden="true">*</span>
                      </label>
                      <div className="login-password-wrap">
                        <input
                          id="sit-password"
                          name="access_key_entry"
                          type={showPassword || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                          autoComplete="off"
                          autoCorrect="off"
                          spellCheck={false}
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-protonpass-ignore="true"
                          data-form-type="other"
                          className={`login-inline-input mono login-password-input ${
                            !showPassword && SUPPORTS_TEXT_SECURITY
                              ? 'login-password-masked'
                              : ''
                          }`}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setAuthError('');
                            setAuthErrorCode('');
                          }}
                          placeholder="Enter your password"
                          aria-required="true"
                          aria-invalid={Boolean(authError && !password.trim())}
                        />
                        <button
                          type="button"
                          className="login-eye-btn"
                          aria-pressed={showPassword}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                    </div>

                    <div className="login-inline-actions">
                      <button type="submit" className="btn btn-primary">
                        Log In
                      </button>
                      <button
                        type="button"
                        className="login-switch-link"
                        onClick={() => handleSwitchMode('register', { preserveId: Boolean(sitId) })}
                      >
                        First time here? Sign Up
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    className="login-form-inner"
                    onSubmit={handleRegisterSubmit}
                    autoComplete="off"
                    noValidate
                  >
                    <div className="login-inline-field">
                      <label htmlFor="reg-full-name" className="login-inline-label">
                        Full Name <span aria-hidden="true">*</span>
                      </label>
                      <input
                        ref={fullNameInputRef}
                        id="reg-full-name"
                        name="sit_reg_fullname"
                        type="text"
                        autoComplete="off"
                        className="login-inline-input"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="e.g. Solomon Wondimu"
                        aria-required="true"
                      />
                    </div>

                    {renderSitIdField('e.g. SIT-ST-2029-00141')}

                    <div className="login-inline-field">
                      <label htmlFor="reg-role" className="login-inline-label">
                        Role <span aria-hidden="true">*</span>
                      </label>
                      <select
                        id="reg-role"
                        name="sit_reg_role"
                        className="login-inline-input"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                      >
                        {ROLE_SELECT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <span className="login-inline-hint">
                        Auto-syncs with SIT-ST- / SIT-FC- / SIT-LB- prefix; editable manually.
                      </span>
                    </div>

                    <div className="login-inline-field">
                      <label htmlFor="reg-password" className="login-inline-label">
                        Password <span aria-hidden="true">*</span>
                      </label>
                      <div className="login-password-wrap">
                        <input
                          id="reg-password"
                          name="reg_access_key_entry"
                          type={showPassword || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                          autoComplete="off"
                          autoCorrect="off"
                          spellCheck={false}
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-protonpass-ignore="true"
                          data-form-type="other"
                          className={`login-inline-input mono login-password-input ${
                            !showPassword && SUPPORTS_TEXT_SECURITY
                              ? 'login-password-masked'
                              : ''
                          }`}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setAuthError('');
                          }}
                          placeholder="Create any password"
                          aria-required="true"
                        />
                        <button
                          type="button"
                          className="login-eye-btn"
                          aria-pressed={showPassword}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                    </div>

                    <div className="login-inline-actions">
                      <button type="submit" className="btn btn-primary">
                        Create Account
                      </button>
                      <button
                        type="button"
                        className="login-switch-link"
                        onClick={() => handleSwitchMode('signin')}
                      >
                        Already registered? Log In
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Pure Geometric Brand Artwork Panel (No Overlay Text) */}
        <div className="login-artwork" aria-hidden="true">
          <SitGeometricBrandArtwork />
        </div>
      </main>
    </div>
  );
}
