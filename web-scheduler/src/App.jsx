import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import sitLogoDark from './assets/sit-logo-dark.png';
import BookingAdvisorView from './components/BookingConflictAdvisor';
import BookingModal from './components/BookingModal';
import LibrarianPanel from './components/LibrarianPanel';
import LibraryAnalytics from './components/LibraryAnalytics';
import LoginPage from './components/LoginPage';
import MyActiveBooking from './components/MyActiveBooking';
import Navbar from './components/Navbar';
import PolicyAboutModal from './components/PolicyAboutModal';
import StatusBadge from './components/StatusBadge';
import ToastContainer from './components/ToastContainer';
import WorkstationGrid from './components/WorkstationGrid';
import {
  getDemandLabelLocalized,
  getUiCopy,
  readSavedLanguage,
  saveLanguage,
} from './config/i18n';
import { LIBRARY_POLICY } from './config/libraryPolicy';
import { checkBackendHealth, subscribeBackendStatus } from './services/apiClient';
import {
  cancelBooking,
  checkInBooking,
  computeLiveMetrics,
  createEmptySchedulerState,
  createBooking,
  fetchSchedulerState,
  forceReleaseBooking,
  getEffectiveNow,
  isActiveBooking,
  recordConflictAttempt,
  resetSchedulerDemoData,
  simulateClockAdvance,
  toggleMaintenanceMode,
} from './services/schedulerService';
import {
  USER_ROLES,
  clearScopedSession,
  createScopedSession,
  readScopedSession,
} from './utils/authSecurity';
import { isWithinOperatingHours } from './utils/timeUtils';
import './App.css';

export default function App() {
  const [lang, setLang] = useState(() => readSavedLanguage());
  const [currentUser, setCurrentUser] = useState(() => readScopedSession());
  const [loginEntry, setLoginEntry] = useState({ screen: 'choice', mode: 'signin' });
  const [schedulerState, setSchedulerState] = useState(() => createEmptySchedulerState());
  const [backendStatus, setBackendStatus] = useState({ connected: false, checking: true, lastError: '' });
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState('workstations');
  const [bookingModalStation, setBookingModalStation] = useState(null);
  const [bookingModalPreset, setBookingModalPreset] = useState(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const toastSeqRef = useRef(1);
  const toastTimersRef = useRef(new Map());
  const schedulerStateRef = useRef(schedulerState);

  useEffect(() => {
    schedulerStateRef.current = schedulerState;
  }, [schedulerState]);

  const pushToast = useCallback((message, type = 'info') => {
    const id = `toast-${toastSeqRef.current++}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      toastTimersRef.current.delete(id);
    }, 4500);
    toastTimersRef.current.set(id, timer);
  }, []);

  const dismissToast = useCallback((id) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const syncFromJavaBackend = useCallback(async () => {
    const res = await fetchSchedulerState();
    if (res.ok && res.state) {
      schedulerStateRef.current = res.state;
      setSchedulerState(res.state);
      if (res.releasedEvents.length > 0) {
        res.releasedEvents.forEach((msg) => pushToast(msg, 'warning'));
      }
    }
  }, [pushToast]);

  // Initial sync + Java backend health subscription
  useEffect(() => {
    const unsub = subscribeBackendStatus(setBackendStatus);
    checkBackendHealth().then((alive) => {
      if (alive) {
        syncFromJavaBackend();
      }
    });
    return unsub;
  }, [syncFromJavaBackend]);

  // 1-second visual countdown tick + periodic/grace-expiry sync with Java server
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);

      const currentState = schedulerStateRef.current;
      const currentEffective = getEffectiveNow(currentState);
      const hasExpired = currentState.bookings.some(
        (b) =>
          (b.status === 'RESERVED' && currentEffective >= b.graceExpiresAt) ||
          (b.status === 'IN_USE' && currentEffective >= b.endAt),
      );
      if (hasExpired || now % 5000 < 1000) {
        syncFromJavaBackend();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [syncFromJavaBackend]);

  const effectiveNow = nowTick + (Number(schedulerState.clockOffsetMs) || 0);

  const copy = useMemo(() => getUiCopy(lang), [lang]);

  const handleChangeLang = useCallback((nextLang) => {
    setLang(nextLang);
    saveLanguage(nextLang);
  }, []);

  const roleTabs = useMemo(() => {
    const base = [
      { id: 'workstations', label: copy.tabWorkstations },
      { id: 'advisor', label: copy.tabAdvisor },
      { id: 'analytics', label: copy.tabAnalytics },
    ];
    if (currentUser?.role === USER_ROLES.COORDINATOR) {
      base.push({ id: 'admin', label: copy.tabAdmin });
    }
    return base;
  }, [
    currentUser?.role,
    copy.tabWorkstations,
    copy.tabAdvisor,
    copy.tabAnalytics,
    copy.tabAdmin,
  ]);

  const effectiveTab = roleTabs.some((t) => t.id === activeTab)
    ? activeTab
    : 'workstations';

  const metrics = useMemo(
    () =>
      computeLiveMetrics(
        schedulerState.workstations,
        schedulerState.bookings,
        effectiveNow,
      ),
    [schedulerState.workstations, schedulerState.bookings, effectiveNow],
  );

  const myActiveBooking = useMemo(() => {
    if (!currentUser || currentUser.role === USER_ROLES.GUEST) return null;
    const uid = String(currentUser.studentId || '').toUpperCase();
    return (
      schedulerState.bookings.find(
        (b) => String(b.userId || '').toUpperCase() === uid && isActiveBooking(b),
      ) || null
    );
  }, [schedulerState.bookings, currentUser]);

  const isOpenNow = isWithinOperatingHours(effectiveNow);
  const isLibrarian = currentUser?.role === USER_ROLES.COORDINATOR;
  const isGuest = currentUser?.role === USER_ROLES.GUEST;

  const handleLoginSuccess = ({ studentId, fullName, role }) => {
    const scoped = createScopedSession({ studentId, fullName, role });
    setCurrentUser(scoped);
    setActiveTab('workstations');
    syncFromJavaBackend();
    pushToast(
      `Welcome, ${scoped.fullName}! Signed in as ${scoped.roleLabel}.`,
      'success',
    );
  };

  const handleGuestContinue = () => {
    const scoped = createScopedSession({ studentId: '', role: USER_ROLES.GUEST });
    setCurrentUser(scoped);
    setActiveTab('workstations');
    syncFromJavaBackend();
    pushToast('Viewing live Digital Library availability in Guest Mode.', 'info');
  };

  const handleOpenAuth = (mode = 'signin') => {
    clearScopedSession();
    setBookingModalStation(null);
    setPolicyModalOpen(false);
    setLoginEntry({ screen: 'credentials', mode });
    setCurrentUser(null);
  };

  const handleSignOut = () => {
    clearScopedSession();
    setBookingModalStation(null);
    setPolicyModalOpen(false);
    setLoginEntry({ screen: 'choice', mode: 'signin' });
    setCurrentUser(null);
  };

  const handleCloseBookingModal = useCallback(() => {
    setBookingModalStation(null);
    setBookingModalPreset(null);
  }, []);

  const handleOpenBookingModal = useCallback((ws, preset = null) => {
    setBookingModalPreset(preset);
    setBookingModalStation(ws);
  }, []);

  const handleConflictResolved = useCallback(
    async (rec, originalPcId) => {
      const res = await recordConflictAttempt(
        originalPcId,
        currentUser?.studentId || 'USER',
        `Advisor resolved conflict: ${rec.title} — ${rec.description}.`,
      );
      if (res.ok && res.state) {
        setSchedulerState(res.state);
      }
      pushToast(`Applied suggestion: ${rec.buttonLabel}.`, 'info');
    },
    [currentUser?.studentId, pushToast],
  );

  const handleClosePolicyModal = useCallback(() => {
    setPolicyModalOpen(false);
  }, []);

  const handleConfirmBooking = async ({
    workstationId,
    dateKey,
    startHour,
    durationHours,
    startAtMs,
    endAtMs,
    durationMinutes,
    rulesAcknowledged,
  }) => {
    const res = await createBooking({
      userId: currentUser?.studentId,
      userName: currentUser?.fullName || currentUser?.roleLabel,
      userRole: currentUser?.role,
      workstationId,
      dateKey,
      startHour,
      durationHours,
      startAtMs,
      endAtMs,
      durationMinutes,
      rulesAcknowledged,
    });
    if (res.state) {
      setSchedulerState(res.state);
    }
    if (!res.ok) {
      return res;
    }
    pushToast(
      `Reserved ${workstationId}! Check in within ${LIBRARY_POLICY.sessionLimits.gracePeriodMinutes} minutes.`,
      'success',
    );
    return { ok: true };
  };

  const handleCheckIn = async (bookingId) => {
    const res = await checkInBooking({
      bookingId,
      actorId: currentUser?.studentId,
      actorRole: currentUser?.role,
    });
    if (res.state) setSchedulerState(res.state);
    if (!res.ok) {
      pushToast(res.error, 'error');
      return;
    }
    pushToast(`Checked in to ${res.booking.workstationId}. Session is now In Use.`, 'success');
  };

  const handleCancel = async (bookingId) => {
    const res = await cancelBooking({
      bookingId,
      actorId: currentUser?.studentId,
      actorRole: currentUser?.role,
    });
    if (res.state) setSchedulerState(res.state);
    if (!res.ok) {
      pushToast(res.error, 'error');
      return;
    }
    pushToast('Booking cancelled. Workstation is now Available.', 'info');
  };

  const handleForceRelease = async (bookingId, asNoShow) => {
    const res = await forceReleaseBooking({
      bookingId,
      actorId: currentUser?.studentId,
      actorRole: currentUser?.role,
      asNoShow,
    });
    if (res.state) setSchedulerState(res.state);
    if (!res.ok) {
      pushToast(res.error, 'error');
      return;
    }
    pushToast(
      asNoShow
        ? `${res.workstationId} released as No-Show.`
        : `${res.workstationId} force-released back to Available.`,
      'warning',
    );
  };

  const handleToggleMaintenance = async (workstationId, reason) => {
    const res = await toggleMaintenanceMode({
      workstationId,
      reason,
      actorId: currentUser?.studentId,
      actorRole: currentUser?.role,
    });
    if (res.state) setSchedulerState(res.state);
    if (!res.ok) {
      pushToast(res.error, 'error');
      return;
    }
    pushToast(
      res.enabled
        ? `${workstationId} placed in Maintenance mode.`
        : `${workstationId} restored to Available.`,
      res.enabled ? 'warning' : 'success',
    );
  };

  const handleSimulatePlusFive = async () => {
    const res = await simulateClockAdvance(5, currentUser?.studentId || 'LIBRARIAN');
    if (res.state) setSchedulerState(res.state);
    if (!res.ok) {
      pushToast(res.error || 'Could not simulate clock.', 'error');
      return;
    }
    if (res.releasedEvents.length > 0) {
      pushToast(
        `Simulated +5 min: ${res.releasedEvents.length} expired reservation(s) auto-released.`,
        'warning',
      );
    } else {
      pushToast('Simulated +5 min: no pending reservations expired.', 'info');
    }
  };

  const handleResetDemo = async () => {
    const res = await resetSchedulerDemoData();
    if (res.state) setSchedulerState(res.state);
    setNowTick(Date.now());
    if (!res.ok) {
      pushToast(res.error || 'Could not reset demo data.', 'error');
      return;
    }
    pushToast(
      `Demo data reset on Java backend to ${LIBRARY_POLICY.inventory.totalWorkstations}-PC baseline.`,
      'success',
    );
  };

  const handleGuestSelectNotice = (ws) => {
    pushToast(
      `${ws.id} is Available. Visit the Digital Library desk with valid ID to request guest access.`,
      'info',
    );
  };

  // Protected route guard: unauthenticated users always land on LoginPage
  if (!currentUser) {
    return (
      <LoginPage
        key={`${loginEntry.screen}-${loginEntry.mode}`}
        lang={lang}
        onChangeLang={handleChangeLang}
        initialScreen={loginEntry.screen}
        initialAuthMode={loginEntry.mode}
        onLoginSuccess={handleLoginSuccess}
        onGuestContinue={handleGuestContinue}
      />
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        tabs={roleTabs}
        activeTab={effectiveTab}
        onSelectTab={setActiveTab}
        effectiveNow={effectiveNow}
        clockOffsetMs={schedulerState.clockOffsetMs}
        onOpenPolicyModal={() => setPolicyModalOpen(true)}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenAuth={handleOpenAuth}
        lang={lang}
        onChangeLang={handleChangeLang}
        copy={copy}
      />

      <main id="main-content" tabIndex={-1} className="container main-content">
        {!backendStatus.checking && !backendStatus.connected && (
          <div className="backend-offline-banner" role="alert">
            <span>
              <strong>Java Backend Offline:</strong> Start the pure JDK server in Terminal 1 with{' '}
              <code className="mono">./java-backend/run.sh</code> (or <code className="mono">java-backend\run.bat</code>).
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={syncFromJavaBackend}
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Live Dynamic Summary Strip */}
        <section className="summary-strip" aria-label="Live Digital Library summary">
          <div className="summary-card">
            <span className="summary-card__label">{copy.availableLabel}</span>
            <strong className="summary-card__value mono">
              {metrics.available} <span className="summary-card__of">/ {metrics.total}</span>
            </strong>
            <span className="summary-card__sub">
              {metrics.inUse} in use · {metrics.reserved} reserved · {metrics.maintenance}{' '}
              maintenance
            </span>
          </div>

          <div className="summary-card">
            <span className="summary-card__label">{copy.liveDemandLabel}</span>
            <div className="summary-card__badge-row">
              <StatusBadge
                status={metrics.demandLevel.id}
                labelOverride={getDemandLabelLocalized(metrics.demandLevel.id, copy)}
              />
              <span className="summary-card__pct mono">{metrics.occupancyPct}%</span>
            </div>
            <span className="summary-card__sub">{copy.dynamicDemandSub}</span>
          </div>

          <div className="summary-card">
            <span className="summary-card__label">{copy.operatingHoursLabel}</span>
            <strong className="summary-card__value mono summary-card__value--sm">
              {LIBRARY_POLICY.operatingHours.display}
            </strong>
            <span className="summary-card__sub">
              {isOpenNow
                ? copy.openNow
                : `${copy.closedNow} (${LIBRARY_POLICY.operatingHours.closedWindowDisplay})`}
            </span>
          </div>

          <div className="summary-card summary-card--power">
            <span className="summary-card__label">{copy.sessionPolicyLabel}</span>
            <strong className="summary-card__value summary-card__value--sm">
              4 hrs max · 5 min grace
            </strong>
            <span className="summary-card__sub summary-card__sub--warn">
              ⚡ {copy.noUpsShort}
            </span>
          </div>
        </section>

        {/* Persistent Compact Lab Conduct & Power Notice Strip (Student & Faculty) */}
        {effectiveTab === 'workstations' && !isLibrarian && !isGuest && (
          <div className="conduct-strip" role="note" aria-label="Lab conduct and power notice">
            <span className="conduct-strip__title">{copy.conductStripTitle}</span>
            <span className="conduct-strip__items">
              <strong>{copy.conductQuiet}</strong>
              <span aria-hidden="true"> · </span>
              <span>{copy.conductNoSoftware}</span>
              <span aria-hidden="true"> · </span>
              <span className="conduct-strip__power">⚡ {copy.conductNoUps}</span>
            </span>
          </div>
        )}

        {/* Role-specific top panel */}
        {effectiveTab === 'workstations' && !isLibrarian && !isGuest && (
          <MyActiveBooking
            booking={myActiveBooking}
            workstations={schedulerState.workstations}
            effectiveNow={effectiveNow}
            copy={copy}
            onCheckIn={handleCheckIn}
            onCancel={handleCancel}
          />
        )}

        {effectiveTab === 'workstations' && isGuest && (
          <section className="guest-guide-card" aria-labelledby="guest-guide-heading">
            <div className="guest-guide-card__body">
              <h2 id="guest-guide-heading" className="guest-guide-card__title">
                {copy.guestHeading}
              </h2>
              <p className="guest-guide-card__text">
                You are viewing live availability across all{' '}
                {LIBRARY_POLICY.inventory.totalWorkstations} workstations (
                {LIBRARY_POLICY.hardware.specsFull}). Guests may view availability here; to
                reserve a workstation, please present valid identification at the{' '}
                <strong>SIT Library Desk</strong> or sign in with an SIT ID.
              </p>
              <ul className="guest-guide-card__rules">
                {LIBRARY_POLICY.mandatoryRules.map((rule) => (
                  <li key={rule.id}>{rule.title}</li>
                ))}
                <li>{LIBRARY_POLICY.hardware.upsNotice}</li>
              </ul>
            </div>
            <button type="button" className="btn btn-primary" onClick={handleSignOut}>
              {copy.signIn}
            </button>
          </section>
        )}

        {/* Active Tab View */}
        {effectiveTab === 'workstations' && (
          <div id="panel-workstations" role="tabpanel" aria-labelledby="tab-workstations">
            <WorkstationGrid
              workstations={schedulerState.workstations}
              bookings={schedulerState.bookings}
              effectiveNow={effectiveNow}
              currentUser={currentUser}
              copy={copy}
              onOpenBookingModal={(ws) => handleOpenBookingModal(ws, null)}
              onCheckIn={handleCheckIn}
              onCancel={handleCancel}
              onForceRelease={handleForceRelease}
              onToggleMaintenance={handleToggleMaintenance}
              onGuestSelectNotice={handleGuestSelectNotice}
            />
          </div>
        )}

        {effectiveTab === 'advisor' && (
          <div id="panel-advisor" role="tabpanel" aria-labelledby="tab-advisor">
            <BookingAdvisorView
              schedulerState={schedulerState}
              effectiveNow={effectiveNow}
              currentUser={currentUser}
              onQuickBook={(ws, preset) => handleOpenBookingModal(ws, preset)}
            />
          </div>
        )}

        {effectiveTab === 'analytics' && (
          <div id="panel-analytics" role="tabpanel" aria-labelledby="tab-analytics">
            <LibraryAnalytics
              schedulerState={schedulerState}
              effectiveNow={effectiveNow}
              currentUser={currentUser}
              onNotify={pushToast}
            />
          </div>
        )}

        {effectiveTab === 'admin' && isLibrarian && (
          <div id="panel-admin" role="tabpanel" aria-labelledby="tab-admin">
            <LibrarianPanel
              metrics={metrics}
              auditLogs={schedulerState.auditLogs}
              clockOffsetMs={schedulerState.clockOffsetMs}
              onSimulatePlusFive={handleSimulatePlusFive}
              onResetDemo={handleResetDemo}
              onNotify={pushToast}
            />
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <div className="site-footer__brand">
            <img
              src={sitLogoDark}
              alt="Shaggar Institute of Technology emblem"
              className="site-footer__logo"
              width="44"
              height="35"
            />
            <div className="site-footer__identity">
              <p className="site-footer__motto">
                {LIBRARY_POLICY.systemShortName} — {LIBRARY_POLICY.institutionName}
              </p>
              <p className="site-footer__meta">
                {LIBRARY_POLICY.roomZone} · {LIBRARY_POLICY.inventory.totalWorkstations} PCs (
                {LIBRARY_POLICY.inventory.firstId}–{LIBRARY_POLICY.inventory.lastId}) ·{' '}
                {LIBRARY_POLICY.operatingHours.display} · Baseline{' '}
                {LIBRARY_POLICY.governance.policyBaselineDate}
              </p>
            </div>
          </div>

          <div className="site-footer__actions">
            <p className="site-footer__approval">
              Approved by {LIBRARY_POLICY.governance.approvedBy} (
              {LIBRARY_POLICY.governance.approvedByRole})
            </p>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setPolicyModalOpen(true)}
            >
              {copy.policyFooterBtn}
            </button>
          </div>
        </div>
      </footer>

      {bookingModalStation && (
        <BookingModal
          workstation={bookingModalStation}
          workstations={schedulerState.workstations}
          bookings={schedulerState.bookings}
          initialPreset={bookingModalPreset}
          currentUser={currentUser}
          effectiveNow={effectiveNow}
          onConfirmBooking={handleConfirmBooking}
          onConflictResolved={handleConflictResolved}
          onClose={handleCloseBookingModal}
        />
      )}

      {policyModalOpen && (
        <PolicyAboutModal onClose={handleClosePolicyModal} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
