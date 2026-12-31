import { useEffect, useMemo, useRef, useState } from 'react';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import { analyzeBookingRequest } from '../services/advisorAnalyticsService';
import { isActiveBooking } from '../services/schedulerService';
import {
  buildDateStripDays,
  buildOperatingDaySlots,
} from '../utils/ethiopianDateTime';
import {
  formatDurationLabel,
  formatTime12h,
  intervalsOverlap,
} from '../utils/timeUtils';
import { InlineModalAdvisor } from './BookingConflictAdvisor';
import './BookingModal.css';

const HOURLY_PRESETS = [
  { hours: 1, label: '1 hr' },
  { hours: 2, label: '2 hrs' },
  { hours: 3, label: '3 hrs' },
  { hours: 4, label: '4 hrs max' },
];

const MAX_HOURS = 4;

export default function BookingModal({
  workstation,
  workstations = [],
  bookings = [],
  initialPreset = null,
  currentUser,
  effectiveNow,
  onConfirmBooking,
  onConflictResolved,
  onClose,
}) {
  const days = useMemo(() => buildDateStripDays(effectiveNow, 10), [effectiveNow]);
  const [activeStationId, setActiveStationId] = useState(() => workstation.id);
  const [selectedDayKey, setSelectedDayKey] = useState(
    () => initialPreset?.dateKey || days[0].key,
  );
  const [selectedRange, setSelectedRange] = useState(() =>
    initialPreset && Number.isInteger(initialPreset.startIdx)
      ? {
          startIdx: initialPreset.startIdx,
          endIdx: Number.isInteger(initialPreset.endIdx)
            ? initialPreset.endIdx
            : initialPreset.startIdx,
        }
      : { startIdx: null, endIdx: null },
  );
  const [advisorRequestOverride, setAdvisorRequestOverride] = useState(null);
  const [advisorAnalysis, setAdvisorAnalysis] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [rulesAcknowledged, setRulesAcknowledged] = useState(false);
  const [error, setError] = useState('');

  const activeWorkstation = useMemo(
    () => workstations.find((w) => w.id === activeStationId) || workstation,
    [workstations, activeStationId, workstation],
  );

  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const prevFocused = document.activeElement;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  const activeDay = days.find((d) => d.key === selectedDayKey) || days[0];

  const slotStates = useMemo(() => {
    const rawSlots = buildOperatingDaySlots(activeDay.date);
    const activeWsBookings = bookings.filter(
      (b) => b.workstationId === activeWorkstation.id && isActiveBooking(b),
    );

    return rawSlots.map((slot) => {
      const isBooked = activeWsBookings.some((b) =>
        intervalsOverlap(slot.startMs, slot.endMs, b.startAt, b.endAt),
      );
      const isPassed = slot.endMs <= effectiveNow;

      let status = 'AVAILABLE';
      if (isBooked) status = 'FULL';
      else if (isPassed) status = 'PASSED';

      return {
        ...slot,
        status,
        isSelectable: status === 'AVAILABLE',
      };
    });
  }, [activeDay.date, bookings, activeWorkstation.id, effectiveNow]);

  const bookedCount = useMemo(
    () => slotStates.filter((s) => s.status === 'FULL').length,
    [slotStates],
  );

  const selectedCount =
    selectedRange.startIdx !== null && selectedRange.endIdx !== null
      ? selectedRange.endIdx - selectedRange.startIdx + 1
      : 0;

  const firstSelectedSlot =
    selectedRange.startIdx !== null ? slotStates[selectedRange.startIdx] : null;
  const lastSelectedSlot =
    selectedRange.endIdx !== null ? slotStates[selectedRange.endIdx] : null;

  // Fetch Live Inline Advisor Analysis from Java POST /api/advisor/analyze
  useEffect(() => {
    let cancelled = false;
    const reqStartIdx =
      advisorRequestOverride?.startIdx ?? selectedRange.startIdx;
    const reqDur =
      advisorRequestOverride?.durationHours ??
      (selectedCount > 0 ? selectedCount : 1);

    const targetSlot =
      reqStartIdx !== null && reqStartIdx !== undefined
        ? slotStates[reqStartIdx]
        : slotStates.find((s) => s.isSelectable) || slotStates[0];

    if (!targetSlot) return undefined;

    analyzeBookingRequest({
      pcId: activeWorkstation.id,
      dateKey: activeDay.key,
      startHour: targetSlot.hour24,
      durationHours: reqStartIdx === null || reqStartIdx === undefined ? 1 : reqDur,
      userId: currentUser?.studentId || '',
    }).then((result) => {
      if (!cancelled) {
        setAdvisorAnalysis(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    advisorRequestOverride,
    selectedRange.startIdx,
    selectedCount,
    slotStates,
    activeWorkstation.id,
    activeDay.key,
    currentUser?.studentId,
  ]);

  const handleSelectDay = (dayKey) => {
    setSelectedDayKey(dayKey);
    setSelectedRange({ startIdx: null, endIdx: null });
    setAdvisorRequestOverride(null);
    setError('');
  };

  const handleSlotClick = (slotIdx) => {
    const clicked = slotStates[slotIdx];
    if (!clicked || clicked.status === 'PASSED') return;

    if (clicked.status === 'FULL') {
      setError('');
      setAdvisorRequestOverride({
        startIdx: slotIdx,
        durationHours: Math.max(1, selectedCount || 1),
      });
      return;
    }

    setError('');
    setAdvisorRequestOverride(null);

    const { startIdx, endIdx } = selectedRange;

    // Nothing selected yet -> start 1-hour selection
    if (startIdx === null || endIdx === null) {
      setSelectedRange({ startIdx: slotIdx, endIdx: slotIdx });
      return;
    }

    // Clicking the sole selected slot deselects it
    if (startIdx === slotIdx && endIdx === slotIdx) {
      setSelectedRange({ startIdx: null, endIdx: null });
      return;
    }

    // Adjacent click right before startIdx -> extend backward
    if (slotIdx === startIdx - 1) {
      if (endIdx - slotIdx + 1 > MAX_HOURS) {
        setError('Hard cap reached: maximum 4 consecutive hours (4 hrs max) per reservation.');
        return;
      }
      setSelectedRange({ startIdx: slotIdx, endIdx });
      return;
    }

    // Adjacent click right after endIdx -> extend forward
    if (slotIdx === endIdx + 1) {
      if (slotIdx - startIdx + 1 > MAX_HOURS) {
        setError('Hard cap reached: maximum 4 consecutive hours (4 hrs max) per reservation.');
        return;
      }
      setSelectedRange({ startIdx, endIdx: slotIdx });
      return;
    }

    // Clicking an edge slot of a multi-hour selection trims it back by 1 hour
    if (slotIdx === startIdx) {
      setSelectedRange({ startIdx: startIdx + 1, endIdx });
      return;
    }
    if (slotIdx === endIdx) {
      setSelectedRange({ startIdx, endIdx: endIdx - 1 });
      return;
    }

    // Otherwise start a fresh 1-hour selection at the clicked slot
    setSelectedRange({ startIdx: slotIdx, endIdx: slotIdx });
  };

  const handleApplyDurationChip = (hours) => {
    setError('');
    let anchor = selectedRange.startIdx;

    // If nothing selected yet, pick the earliest available slot
    if (anchor === null) {
      const firstAvail = slotStates.findIndex((s) => s.isSelectable);
      if (firstAvail === -1) {
        setError('No available time slots remain on this day.');
        return;
      }
      anchor = firstAvail;
    }

    // Ensure contiguous availability from anchor..anchor+hours-1
    const targetEnd = anchor + hours - 1;
    if (targetEnd >= slotStates.length) {
      setSelectedRange({ startIdx: anchor, endIdx: slotStates.length - 1 });
      setAdvisorRequestOverride({ startIdx: anchor, durationHours: hours });
      setError(`Only ${slotStates.length - anchor} hr(s) remain before 06:00 AM closing.`);
      return;
    }

    let maxValidEnd = anchor;
    for (let i = anchor; i <= targetEnd; i += 1) {
      if (!slotStates[i].isSelectable) {
        setSelectedRange({ startIdx: anchor, endIdx: maxValidEnd });
        setAdvisorRequestOverride({ startIdx: anchor, durationHours: hours });
        setError(
          `Cannot extend to ${hours} hrs — ${slotStates[i].intlLabel} is already ${
            slotStates[i].status === 'FULL' ? 'full' : 'passed'
          }. Use a 1-click Advisor fix below.`,
        );
        return;
      }
      maxValidEnd = i;
    }

    setAdvisorRequestOverride(null);
    setSelectedRange({ startIdx: anchor, endIdx: maxValidEnd });
  };

  const handleApplyRecommendation = (rec) => {
    if (!rec?.payload) return;
    const { pcId, dateKey, startIdx, endIdx } = rec.payload;
    if (pcId && pcId !== activeStationId) {
      setActiveStationId(pcId);
    }
    if (dateKey && dateKey !== selectedDayKey) {
      setSelectedDayKey(dateKey);
    }
    setSelectedRange({ startIdx, endIdx });
    setAdvisorRequestOverride(null);
    setError('');
    onConflictResolved?.(rec, activeWorkstation.id);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!firstSelectedSlot || !lastSelectedSlot) {
      setError('Please select at least 1 available hourly time slot.');
      return;
    }
    setSubmitting(true);
    const res = await onConfirmBooking({
      workstationId: activeWorkstation.id,
      dateKey: activeDay.key,
      startHour: firstSelectedSlot.hour24,
      durationHours: selectedCount,
      startAtMs: firstSelectedSlot.startMs,
      endAtMs: lastSelectedSlot.endMs,
      durationMinutes: selectedCount * 60,
      rulesAcknowledged,
    });
    setSubmitting(false);
    if (res && !res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    onClose();
  };

  const sessionWindowText =
    firstSelectedSlot && lastSelectedSlot
      ? `${activeDay.gregorian}, ${formatTime12h(firstSelectedSlot.startMs)} – ${formatTime12h(
          lastSelectedSlot.endMs,
        )}`
      : 'Pick a slot above';

  return (
    <div
      className="aegis-modal-backdrop aegis-modal-backdrop--dark"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="aegis-modal aegis-modal--dark"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        aria-describedby="booking-modal-subtitle"
      >
        {/* Compact Header */}
        <div className="dk-header">
          <div>
            <p className="dk-eyebrow">
              {LIBRARY_POLICY.roomZone} · {activeWorkstation.zone} ·{' '}
              {activeWorkstation.category}
            </p>
            <h2 id="booking-modal-title" className="dk-title">
              Reserve <span className="mono">{activeWorkstation.id}</span>
            </h2>
            <p id="booking-modal-subtitle" className="dk-subtitle">
              {activeWorkstation.specs} · Hours: {LIBRARY_POLICY.operatingHours.display}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="dk-close"
            aria-label="Close reservation dialog"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form className="dk-form" onSubmit={handleSubmit} noValidate>
          {/* Compact Account + No UPS Strip */}
          <div className="dk-meta-row">
            <div className="dk-account-pill">
              <span className="dk-account-pill__label">Reserving as</span>
              <span className="dk-account-pill__val">
                {currentUser?.fullName ? `${currentUser.fullName} · ` : ''}
                <span className="mono">{currentUser?.studentId}</span> ({currentUser?.roleLabel})
              </span>
            </div>
            <div className="dk-ups-pill" role="note">
              <span aria-hidden="true">⚡</span>{' '}
              <strong>No UPS Backup</strong> — Save your work frequently
            </div>
          </div>

          {/* Horizontal Dual-Calendar Date Strip */}
          <div
            className="dk-date-strip"
            role="tablist"
            aria-label="Select reservation date (Gregorian and Ethiopian)"
          >
            {days.map((day) => {
              const isActive = day.key === activeDay.key;
              return (
                <button
                  key={day.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`dk-date-card ${isActive ? 'dk-date-card--active' : ''}`}
                  onClick={() => handleSelectDay(day.key)}
                >
                  <span className="dk-date-card__top">{day.weekday}</span>
                  <span className="dk-date-card__greg">{day.gregorian}</span>
                  <span className="dk-date-card__eth">{day.ethiopian}</span>
                </button>
              );
            })}
          </div>

          <hr className="dk-divider" />

          {/* Available Times Header Row */}
          <div className="dk-times-head">
            <h3 className="dk-times-title">Available times</h3>
            <span className="dk-times-count mono">
              {bookedCount} of {slotStates.length} booked this day
            </span>
          </div>

          {/* Quick Duration Chips */}
          <div className="dk-chips-row" role="group" aria-label="Quick contiguous duration">
            <span className="dk-chips-label">Quick select:</span>
            {HOURLY_PRESETS.map((preset) => {
              const isActive = selectedCount === preset.hours;
              return (
                <button
                  key={preset.hours}
                  type="button"
                  className={`dk-chip ${isActive ? 'dk-chip--active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => handleApplyDurationChip(preset.hours)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="dk-error" role="alert" aria-live="assertive">
              {error}
            </div>
          )}

          {/* Live Inline Booking & Conflict Advisor */}
          <InlineModalAdvisor
            analysis={advisorAnalysis}
            onApplyRecommendation={handleApplyRecommendation}
          />

          {/* 4-Column Dual-Clock Time-Slot Grid */}
          <div
            className="dk-slot-grid"
            role="group"
            aria-label="Hourly time slots from 9:00 AM to 6:00 AM"
          >
            {slotStates.map((slot) => {
              const isSelected =
                selectedRange.startIdx !== null &&
                selectedRange.endIdx !== null &&
                slot.index >= selectedRange.startIdx &&
                slot.index <= selectedRange.endIdx;

              const statusText = isSelected
                ? 'Selected'
                : slot.status === 'PASSED'
                  ? 'Already passed'
                  : slot.status === 'FULL'
                    ? 'Slot full'
                    : 'Available';

              const tileClass = isSelected
                ? 'dk-slot--selected'
                : slot.status === 'AVAILABLE'
                  ? 'dk-slot--available'
                  : slot.status === 'FULL'
                    ? 'dk-slot--full'
                    : 'dk-slot--passed';

              return (
                <button
                  key={slot.startMs}
                  type="button"
                  disabled={slot.status === 'PASSED'}
                  aria-pressed={isSelected}
                  aria-label={`${slot.intlLabel} (${slot.ethLabel}): ${statusText}`}
                  className={`dk-slot ${tileClass} ${
                    slot.status === 'FULL' ? 'dk-slot--inspectable' : ''
                  }`}
                  onClick={() => handleSlotClick(slot.index)}
                >
                  <span className="dk-slot__intl">{slot.intlLabel}</span>
                  <span className="dk-slot__eth">{slot.ethLabel}</span>
                  <span className="dk-slot__status">{statusText}</span>
                </button>
              );
            })}
          </div>

          {/* Compact Session Summary Bar */}
          <div className="dk-summary" aria-live="polite">
            <div className="dk-summary__item">
              <span className="dk-summary__label">Session Window</span>
              <span className="dk-summary__val mono">{sessionWindowText}</span>
            </div>
            <div className="dk-summary__item">
              <span className="dk-summary__label">Length</span>
              <span className="dk-summary__val mono">
                {selectedCount > 0 ? formatDurationLabel(selectedCount * 60) : '—'}
              </span>
            </div>
            <div className="dk-summary__item">
              <span className="dk-summary__label">Grace Period</span>
              <span className="dk-summary__val mono">
                {LIBRARY_POLICY.sessionLimits.gracePeriodMinutes} min to check in
              </span>
            </div>
          </div>

          {/* Mandatory Lab Rules Acknowledgment (Q6) */}
          <fieldset className="dk-rules">
            <legend className="dk-rules__legend">
              Mandatory Operational Rules (Q6)
            </legend>
            <ol className="dk-rules__list">
              {LIBRARY_POLICY.mandatoryRules.map((rule) => (
                <li key={rule.id}>
                  <strong>{rule.title}.</strong> {rule.detail}
                </li>
              ))}
              <li>
                <strong>No UPS backup power.</strong> Save your work frequently.
              </li>
            </ol>

            <label className="dk-rules__confirm" htmlFor="rules-ack-checkbox">
              <input
                id="rules-ack-checkbox"
                type="checkbox"
                checked={rulesAcknowledged}
                onChange={(e) => {
                  setRulesAcknowledged(e.target.checked);
                  setError('');
                }}
              />
              <span>
                I acknowledge the Q6 lab rules (<strong>quiet environment</strong>,{' '}
                <strong>no unauthorized software</strong>), No UPS backup, and the{' '}
                <strong>{LIBRARY_POLICY.sessionLimits.gracePeriodMinutes}-minute</strong>{' '}
                no-show auto-release policy.
              </span>
            </label>
          </fieldset>

          {/* Footer Actions */}
          <div className="dk-footer">
            <button type="button" className="dk-btn-cancel" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="dk-btn-confirm"
              aria-disabled={
                !rulesAcknowledged || selectedCount === 0 ? 'true' : undefined
              }
            >
              Confirm Reservation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
