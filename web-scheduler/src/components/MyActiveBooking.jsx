import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  BOOKING_STATUS,
  getWorkstationCurrentState,
} from '../services/schedulerService';
import {
  formatCountdownMMSS,
  formatDurationLabel,
  formatRemainingDuration,
  formatTime12h,
} from '../utils/timeUtils';
import StatusBadge from './StatusBadge';
import './MyActiveBooking.css';

export default function MyActiveBooking({
  booking,
  workstations,
  effectiveNow,
  copy,
  onCheckIn,
  onCancel,
}) {
  if (!booking) {
    return (
      <section className="my-booking my-booking--empty" aria-labelledby="my-booking-heading">
        <div className="my-booking__empty-content">
          <h2 id="my-booking-heading" className="my-booking__title">
            {copy?.myBookingTitle || 'My Active Booking'}
          </h2>
          <p className="my-booking__empty-text">
            You do not have an active reservation right now. Select any{' '}
            <strong>Available</strong> workstation below to reserve a session (up to{' '}
            {LIBRARY_POLICY.sessionLimits.maxDurationMinutes} min / 4 hours).
          </p>
        </div>
        <div className="my-booking__rule-pill">
          <span aria-hidden="true">◷</span> {LIBRARY_POLICY.sessionLimits.gracePeriodMinutes}-min check-in grace
        </div>
      </section>
    );
  }

  const ws = workstations.find((item) => item.id === booking.workstationId);
  const isReserved = booking.status === BOOKING_STATUS.RESERVED;
  const graceLeftMs = isReserved ? Math.max(0, booking.graceExpiresAt - effectiveNow) : 0;
  const sessionLeftMs = Math.max(0, booking.endAt - effectiveNow);
  const graceUrgent = isReserved && graceLeftMs > 0 && graceLeftMs <= 90 * 1000;
  const wsStatus = ws
    ? getWorkstationCurrentState(ws, [booking], effectiveNow).status
    : booking.status;

  return (
    <section
      className={`my-booking ${isReserved ? 'my-booking--reserved' : 'my-booking--in-use'}`}
      aria-labelledby="my-booking-heading"
    >
      <div className="my-booking__header">
        <div className="my-booking__title-row">
          <h2 id="my-booking-heading" className="my-booking__title">
            {copy?.myBookingTitle || 'My Active Booking'}
          </h2>
          <StatusBadge status={wsStatus} />
        </div>
        <p className="my-booking__meta">
          <strong className="mono my-booking__pc">{booking.workstationId}</strong>
          <span aria-hidden="true"> · </span>
          <span>{ws?.specs || LIBRARY_POLICY.hardware.specsFull}</span>
          <span aria-hidden="true"> · </span>
          <span className="my-booking__no-ups">
            ⚡ {LIBRARY_POLICY.hardware.upsShortBadge} (save work frequently)
          </span>
        </p>
      </div>

      <div className="my-booking__details">
        <div className="my-booking__metric">
          <span className="my-booking__metric-label">Scheduled Window</span>
          <span className="my-booking__metric-value mono">
            {formatTime12h(booking.startAt)} – {formatTime12h(booking.endAt)}
          </span>
          <span className="my-booking__metric-sub">
            {formatDurationLabel(booking.durationMinutes)} session
          </span>
        </div>

        <div className="my-booking__metric" aria-live="off">
          <span className="my-booking__metric-label">
            {isReserved ? 'Check-In Grace Left' : 'Session Time Left'}
          </span>
          <span
            className={`my-booking__countdown mono ${
              graceUrgent ? 'my-booking__countdown--urgent' : ''
            }`}
          >
            {isReserved
              ? formatCountdownMMSS(graceLeftMs)
              : formatRemainingDuration(sessionLeftMs)}
          </span>
          <span className="my-booking__metric-sub">
            {isReserved
              ? 'Auto-releases if not checked in'
              : 'Checked in & active'}
          </span>
        </div>

        <div className="my-booking__actions">
          {isReserved && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onCheckIn(booking.id)}
            >
              {copy?.checkInBtn || 'Check In'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onCancel(booking.id)}
          >
            {copy?.cancelBtn || 'Cancel Booking'}
          </button>
        </div>
      </div>
    </section>
  );
}
