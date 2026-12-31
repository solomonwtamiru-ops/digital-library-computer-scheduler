import { useEffect, useMemo, useState } from 'react';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  analyzeBookingRequest,
  buildDateStripDays,
  getSmartSlotRecommendations,
} from '../services/advisorAnalyticsService';
import { isActiveBooking } from '../services/schedulerService';
import { USER_ROLES } from '../utils/authSecurity';
import { buildOperatingDaySlots } from '../utils/ethiopianDateTime';
import { formatTime12h } from '../utils/timeUtils';
import StatusBadge from './StatusBadge';
import './BookingConflictAdvisor.css';

const DURATION_OPTIONS = [
  { hours: 1, label: '1 hr' },
  { hours: 2, label: '2 hrs' },
  { hours: 3, label: '3 hrs' },
  { hours: 4, label: '4 hrs max' },
];

/**
 * Compact live inline Advisor panel embedded inside the Reserve PC Modal.
 * Evaluates current selection and provides 1-click conflict resolution buttons.
 */
export function InlineModalAdvisor({
  analysis,
  onApplyRecommendation,
  compact = false,
}) {
  if (!analysis) return null;

  if (analysis.status === 'CLEAR') {
    return (
      <div className="advisor-inline advisor-inline--clear" role="status" aria-live="polite">
        <span className="advisor-inline__badge">✓ CLEAR</span>
        <span className="advisor-inline__text">
          No conflicts detected · Ready to book
        </span>
      </div>
    );
  }

  const isConflict = analysis.status === 'CONFLICT';

  return (
    <div
      className={`advisor-inline ${
        isConflict ? 'advisor-inline--conflict' : 'advisor-inline--warning'
      } ${compact ? 'advisor-inline--compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="advisor-inline__head">
        <span className="advisor-inline__title">
          {isConflict ? '⚠ Conflict Advisor' : 'ℹ Active Session Advisory'}
        </span>
        {analysis.recommendations.length > 0 && (
          <span className="advisor-inline__hint">1-click fixes available</span>
        )}
      </div>

      {analysis.conflicts.length > 0 ? (
        <ul className="advisor-inline__reasons">
          {analysis.conflicts.map((c) => (
            <li key={`${c.code}-${c.title}`}>
              <strong>{c.title}:</strong> {c.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="advisor-inline__sub">{analysis.summaryText}</p>
      )}

      {analysis.recommendations.length > 0 && (
        <div className="advisor-inline__fixes" role="group" aria-label="1-click conflict fixes">
          {analysis.recommendations.map((rec) => (
            <button
              key={rec.id}
              type="button"
              className="advisor-fix-btn"
              title={rec.description}
              onClick={() => onApplyRecommendation(rec)}
            >
              <span className="advisor-fix-btn__label">{rec.buttonLabel}</span>
              <span className="advisor-fix-btn__desc">{rec.description}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Full-page Booking Advisor tab for finding conflict-free PCs and quietest hours.
 */
export default function BookingAdvisorView({
  schedulerState,
  effectiveNow,
  currentUser,
  onQuickBook,
}) {
  const days = useMemo(() => buildDateStripDays(effectiveNow, 10), [effectiveNow]);
  const [dateKey, setDateKey] = useState(() => days[0].key);
  const [durationHours, setDurationHours] = useState(2);

  const activeDay = days.find((d) => d.key === dateKey) || days[0];
  const fallbackSlots = useMemo(
    () => buildOperatingDaySlots(activeDay.date),
    [activeDay.date],
  );

  const [selectedHour, setSelectedHour] = useState(() => {
    const firstUpcoming = fallbackSlots.find((s) => s.endMs > effectiveNow);
    return firstUpcoming ? firstUpcoming.hour24 : 9;
  });

  const [smartRecs, setSmartRecs] = useState(null);
  const [slotAnalysis, setSlotAnalysis] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getSmartSlotRecommendations({
      dateKey: activeDay.key,
      startHour: selectedHour,
      durationHours,
    }).then((res) => {
      if (!cancelled) {
        setSmartRecs(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [schedulerState.bookings, schedulerState.workstations, activeDay.key, selectedHour, durationHours]);

  const firstFreePcId =
    smartRecs?.availablePcsForSelection?.[0]?.id ||
    schedulerState.workstations?.[0]?.id ||
    'PC-01';

  useEffect(() => {
    let cancelled = false;
    analyzeBookingRequest({
      pcId: firstFreePcId,
      dateKey: activeDay.key,
      startHour: selectedHour,
      durationHours,
      userId: currentUser?.studentId || '',
    }).then((res) => {
      if (!cancelled) {
        setSlotAnalysis(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    schedulerState.bookings,
    schedulerState.workstations,
    firstFreePcId,
    activeDay.key,
    selectedHour,
    durationHours,
    currentUser?.studentId,
  ]);

  const isGuest = currentUser?.role === USER_ROLES.GUEST;
  const userIdUpper = String(currentUser?.studentId || '').toUpperCase();
  const userActiveBooking = useMemo(() => {
    if (!userIdUpper || isGuest) return null;
    return (
      schedulerState.bookings.find(
        (b) => String(b.userId || '').toUpperCase() === userIdUpper && isActiveBooking(b),
      ) || null
    );
  }, [schedulerState.bookings, userIdUpper, isGuest]);

  const displaySlots = smartRecs?.slots || fallbackSlots;
  const selectedSlotObj = displaySlots.find((s) => s.hour24 === selectedHour);
  const selectedEndSlotObj =
    smartRecs && smartRecs.selectedEndIdx >= 0
      ? displaySlots[smartRecs.selectedEndIdx]
      : null;

  const handleBookQuickPc = (ws, startIdx, endIdx) => {
    onQuickBook(ws, {
      dateKey: activeDay.key,
      startIdx,
      endIdx,
    });
  };

  if (!smartRecs) {
    return (
      <div className="advisor-view">
        <section className="card">
          <h2 className="card-title">Smart Conflict-Free Slot Finder</h2>
          <p className="card-subtitle">
            Connecting to Java JDK ConflictAdvisorService (`http://localhost:8080/api/advisor/recommendations`)...
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="advisor-view">
      {/* Top Advisory Cards: Congestion + Best PC Now */}
      <section className="advisor-hero-grid" aria-label="Smart booking advisories">
        <article className="card advisor-hero-card">
          <div className="advisor-hero-card__top">
            <span className="advisor-eyebrow">Live Congestion Advisory (Q5)</span>
            <StatusBadge status={smartRecs.congestionAdvisory.levelId} />
          </div>
          <p className="advisor-hero-card__main">
            <strong className="mono">{smartRecs.congestionAdvisory.availableCount}</strong> of{' '}
            <span className="mono">{smartRecs.congestionAdvisory.totalCount}</span> PCs free now
          </p>
          <p className="advisor-hero-card__sub">
            {smartRecs.congestionAdvisory.label} ·{' '}
            <span className="mono">{smartRecs.congestionAdvisory.occupancyPct}%</span> live
            occupancy
          </p>
        </article>

        <article className="card advisor-hero-card advisor-hero-card--accent">
          <div className="advisor-hero-card__top">
            <span className="advisor-eyebrow">Best Available PC Right Now</span>
            <span className="advisor-pill-tag">{LIBRARY_POLICY.hardware.specsCompact}</span>
          </div>
          {smartRecs.bestAvailableNow ? (
            <div className="advisor-best-row">
              <div>
                <p className="advisor-hero-card__main mono">
                  {smartRecs.bestAvailableNow.id}
                </p>
                <p className="advisor-hero-card__sub">
                  {smartRecs.bestAvailableNow.zone} · Lowest load today
                </p>
              </div>
              {!isGuest && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const firstUpcoming = smartRecs.slots.find(
                      (s) => s.endMs > effectiveNow,
                    );
                    if (firstUpcoming) {
                      handleBookQuickPc(
                        smartRecs.bestAvailableNow,
                        firstUpcoming.index,
                        firstUpcoming.index,
                      );
                    } else {
                      onQuickBook(smartRecs.bestAvailableNow, null);
                    }
                  }}
                >
                  Book Now
                </button>
              )}
            </div>
          ) : (
            <p className="advisor-hero-card__sub">
              All operational workstations are currently occupied. Check upcoming hours below.
            </p>
          )}
        </article>
      </section>

      {/* Active User Conflict Warning Banner */}
      {userActiveBooking && (
        <div className="advisor-user-alert" role="note">
          <div>
            <strong>1 Active Booking Per User Rule:</strong> You currently hold an active
            session on <strong className="mono">{userActiveBooking.workstationId}</strong> (
            <span className="mono">
              {formatTime12h(userActiveBooking.startAt)} –{' '}
              {formatTime12h(userActiveBooking.endAt)}
            </span>
            ). Overlapping slots will be blocked until that session ends or is cancelled.
          </div>
        </div>
      )}

      {/* Interactive Slot Finder Card */}
      <section className="card advisor-finder" aria-labelledby="advisor-finder-heading">
        <div className="advisor-finder__head">
          <div>
            <h2 id="advisor-finder-heading" className="card-title">
              Smart Conflict-Free Slot Finder
            </h2>
            <p className="card-subtitle">
              Choose a Gregorian / Ethiopian date, desired start time (
              {LIBRARY_POLICY.operatingHours.display}), and duration up to 4 hrs max.
            </p>
          </div>
        </div>

        {/* Date Selector Strip */}
        <div
          className="advisor-date-strip"
          role="tablist"
          aria-label="Select date for conflict finder"
        >
          {days.map((day) => {
            const active = day.key === activeDay.key;
            return (
              <button
                key={day.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`advisor-date-pill ${active ? 'advisor-date-pill--active' : ''}`}
                onClick={() => setDateKey(day.key)}
              >
                <span className="advisor-date-pill__top">{day.weekday}</span>
                <span className="advisor-date-pill__main">{day.gregorian}</span>
                <span className="advisor-date-pill__eth">{day.ethiopian}</span>
              </button>
            );
          })}
        </div>

        {/* Time & Duration Controls */}
        <div className="advisor-controls">
          <div className="advisor-control-field">
            <label htmlFor="advisor-start-hour" className="advisor-label">
              Desired Start Time (Intl. &amp; Eth.)
            </label>
            <select
              id="advisor-start-hour"
              className="advisor-select"
              value={selectedHour}
              onChange={(e) => setSelectedHour(Number(e.target.value))}
            >
              {smartRecs.slots.map((slot) => (
                <option key={slot.hour24} value={slot.hour24}>
                  {slot.intlLabel} — {slot.ethLabel}
                  {slot.endMs <= effectiveNow ? ' (Passed)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="advisor-control-field">
            <span className="advisor-label" id="advisor-duration-label">
              Duration (4-hr hard cap)
            </span>
            <div
              className="advisor-dur-chips"
              role="group"
              aria-labelledby="advisor-duration-label"
            >
              {DURATION_OPTIONS.map((opt) => {
                const active = durationHours === opt.hours;
                return (
                  <button
                    key={opt.hours}
                    type="button"
                    className={`advisor-dur-chip ${active ? 'advisor-dur-chip--active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setDurationHours(opt.hours)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Inline Conflict Notice for Chosen Window */}
        {slotAnalysis?.conflicts?.some(
          (c) =>
            c.code === 'PAST_SLOT' ||
            c.code === 'OUTSIDE_HOURS' ||
            c.code === 'USER_DOUBLE_BOOKING',
        ) && (
          <div className="advisor-window-warn" role="alert">
            {slotAnalysis.conflicts
              .filter(
                (c) =>
                  c.code === 'PAST_SLOT' ||
                  c.code === 'OUTSIDE_HOURS' ||
                  c.code === 'USER_DOUBLE_BOOKING',
              )
              .map((c) => (
                <p key={c.code}>
                  <strong>{c.title}:</strong> {c.message}
                </p>
              ))}
          </div>
        )}

        {/* Quietest Hours Today */}
        <div className="advisor-quiet-section">
          <h3 className="advisor-subhead">
            Recommended Quietest Hours ({activeDay.gregorian} · {activeDay.ethiopian})
          </h3>
          {smartRecs.quietestHours.length === 0 ? (
            <p className="advisor-muted">
              No remaining upcoming {durationHours}-hr windows fit before 06:00 AM on this date.
            </p>
          ) : (
            <div className="advisor-quiet-grid">
              {smartRecs.quietestHours.map((slot) => (
                <button
                  key={slot.hour24}
                  type="button"
                  className={`advisor-quiet-card ${
                    selectedHour === slot.hour24 ? 'advisor-quiet-card--active' : ''
                  }`}
                  onClick={() => setSelectedHour(slot.hour24)}
                >
                  <span className="advisor-quiet-card__intl">{slot.intlLabel}</span>
                  <span className="advisor-quiet-card__eth">{slot.ethLabel}</span>
                  <span className="advisor-quiet-card__avail">
                    {slot.availableCount} PCs free
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Matching Conflict-Free Workstations */}
        <div className="advisor-results-section">
          <div className="advisor-results-head">
            <h3 className="advisor-subhead">
              Conflict-Free Workstations ({smartRecs.availablePcsForSelection.length} ready)
            </h3>
            {selectedSlotObj && selectedEndSlotObj && (
              <span className="advisor-window-pill mono">
                {selectedSlotObj.intlLabel} – {formatTime12h(selectedEndSlotObj.endMs)} (
                {durationHours} hr{durationHours > 1 ? 's' : ''})
              </span>
            )}
          </div>

          {smartRecs.availablePcsForSelection.length === 0 ? (
            <div className="ws-empty" role="status">
              <p className="ws-empty__title">No conflict-free PCs for that exact window</p>
              <p className="ws-empty__text">
                Try one of the recommended quietest hours above or reduce duration to fit an
                open gap.
              </p>
            </div>
          ) : (
            <div className="advisor-pc-grid">
              {smartRecs.availablePcsForSelection.map((ws) => (
                <div key={ws.id} className="advisor-pc-card">
                  <div className="advisor-pc-card__top">
                    <strong className="advisor-pc-card__id mono">{ws.id}</strong>
                    <StatusBadge status="AVAILABLE" compact />
                  </div>
                  <span className="advisor-pc-card__meta">
                    {ws.zone} · {ws.specsCompact}
                  </span>
                  <span className="advisor-pc-card__ups">⚡ No UPS Backup</span>
                  {!isGuest ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        handleBookQuickPc(
                          ws,
                          smartRecs.selectedStartIdx,
                          smartRecs.selectedEndIdx,
                        )
                      }
                    >
                      Book Now
                    </button>
                  ) : (
                    <span className="advisor-pc-card__guest">Sign in or visit desk</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
