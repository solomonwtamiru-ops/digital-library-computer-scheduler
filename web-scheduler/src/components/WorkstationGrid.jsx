import { useEffect, useMemo, useRef, useState } from 'react';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  WORKSTATION_STATUS,
  getWorkstationCurrentState,
} from '../services/schedulerService';
import { USER_ROLES } from '../utils/authSecurity';
import {
  formatCountdownMMSS,
  formatRemainingDuration,
  formatTime12h,
} from '../utils/timeUtils';
import StatusBadge from './StatusBadge';
import './WorkstationGrid.css';

const FILTER_OPTIONS = [
  { id: 'ALL', label: 'All' },
  { id: WORKSTATION_STATUS.AVAILABLE, label: 'Available' },
  { id: WORKSTATION_STATUS.RESERVED, label: 'Reserved' },
  { id: WORKSTATION_STATUS.IN_USE, label: 'In Use' },
  { id: WORKSTATION_STATUS.MAINTENANCE, label: 'Maintenance' },
];

function MaintenanceReasonModal({ workstation, onConfirm, onClose }) {
  const [reason, setReason] = useState(
    workstation.maintenance ? '' : 'Scheduled hardware / software servicing',
  );
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm(workstation.id, reason);
    onClose();
  };

  return (
    <div
      className="aegis-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="aegis-modal maint-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="maint-modal-title"
      >
        <div className="aegis-modal__header">
          <div>
            <p className="aegis-modal__eyebrow">Librarian Maintenance Control</p>
            <h2 id="maint-modal-title" className="aegis-modal__title">
              Set <span className="mono">{workstation.id}</span> to Maintenance
            </h2>
          </div>
          <button
            type="button"
            className="aegis-modal__close"
            aria-label="Close maintenance dialog"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form className="maint-modal__form" onSubmit={handleSubmit}>
          <p className="maint-modal__note">
            Putting this workstation in Maintenance blocks new reservations. If a user is
            currently occupying it, their active booking will be safely released and logged.
          </p>
          <div className="booking-field">
            <label htmlFor="maint-reason-input" className="booking-field__label">
              Maintenance Reason (optional)
            </label>
            <input
              ref={inputRef}
              id="maint-reason-input"
              type="text"
              className="booking-field__input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Windows update, keyboard replacement"
              maxLength={100}
            />
          </div>

          <div className="aegis-modal__footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Enable Maintenance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function WorkstationGrid({
  workstations,
  bookings,
  effectiveNow,
  currentUser,
  copy,
  onOpenBookingModal,
  onCheckIn,
  onCancel,
  onForceRelease,
  onToggleMaintenance,
  onGuestSelectNotice,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [maintTarget, setMaintTarget] = useState(null);

  const isLibrarian = currentUser?.role === USER_ROLES.COORDINATOR;
  const isGuest = currentUser?.role === USER_ROLES.GUEST;
  const userIdUpper = String(currentUser?.studentId || '').toUpperCase();

  const enrichedStations = useMemo(() => {
    return workstations.map((ws) => ({
      ws,
      info: getWorkstationCurrentState(ws, bookings, effectiveNow),
    }));
  }, [workstations, bookings, effectiveNow]);

  const counts = useMemo(() => {
    const map = {
      ALL: enrichedStations.length,
      [WORKSTATION_STATUS.AVAILABLE]: 0,
      [WORKSTATION_STATUS.RESERVED]: 0,
      [WORKSTATION_STATUS.IN_USE]: 0,
      [WORKSTATION_STATUS.MAINTENANCE]: 0,
    };
    for (const item of enrichedStations) {
      map[item.info.status] = (map[item.info.status] || 0) + 1;
    }
    return map;
  }, [enrichedStations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedStations.filter(({ ws, info }) => {
      const matchesStatus = statusFilter === 'ALL' || info.status === statusFilter;
      const matchesQuery =
        !q ||
        ws.id.toLowerCase().includes(q) ||
        ws.zone.toLowerCase().includes(q) ||
        ws.maintenanceReason.toLowerCase().includes(q) ||
        (info.booking?.userId || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [enrichedStations, statusFilter, searchQuery]);

  const handleResetFilters = () => {
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  return (
    <section className="ws-section" aria-labelledby="ws-grid-heading">
      <div className="ws-toolbar">
        <div className="ws-toolbar__title-wrap">
          <h2 id="ws-grid-heading" className="ws-section__title">
            {LIBRARY_POLICY.roomZone} Workstations
          </h2>
          <span className="ws-section__count mono">
            {LIBRARY_POLICY.inventory.firstId} – {LIBRARY_POLICY.inventory.lastId} (
            {LIBRARY_POLICY.inventory.totalWorkstations} PCs)
          </span>
        </div>

        <div className="ws-search-wrap">
          <label htmlFor="ws-search-input" className="sr-only">
            Search workstations by PC ID
          </label>
          <input
            id="ws-search-input"
            type="search"
            className="ws-search-input"
            placeholder={copy?.searchPlaceholder || 'Search PC ID or occupant ID...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="ws-filter-bar" role="group" aria-label="Filter workstations by status">
        {FILTER_OPTIONS.map((opt) => {
          const isActive = statusFilter === opt.id;
          const localizedLabel =
            opt.id === 'ALL'
              ? copy?.filterAll || opt.label
              : opt.id === WORKSTATION_STATUS.AVAILABLE
                ? copy?.filterAvailable || opt.label
                : opt.id === WORKSTATION_STATUS.RESERVED
                  ? copy?.filterReserved || opt.label
                  : opt.id === WORKSTATION_STATUS.IN_USE
                    ? copy?.filterInUse || opt.label
                    : copy?.filterMaintenance || opt.label;
          return (
            <button
              key={opt.id}
              type="button"
              className={`ws-filter-chip ${isActive ? 'ws-filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => setStatusFilter(opt.id)}
            >
              <span>{localizedLabel}</span>
              <span className="ws-filter-chip__count mono">
                ({counts[opt.id] ?? 0})
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="ws-empty" role="status">
          <p className="ws-empty__title">No matching workstations found</p>
          <p className="ws-empty__text">
            No PCs match your selected filter ({statusFilter}) and search query.
          </p>
          <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
            {copy?.clearFilters || 'Clear Filters'}
          </button>
        </div>
      ) : (
        <div className="ws-grid">
          {filtered.map(({ ws, info }) => {
            const { status, booking } = info;
            const isOwnBooking =
              booking && String(booking.userId || '').toUpperCase() === userIdUpper;
            const isReserved = status === WORKSTATION_STATUS.RESERVED;
            const isInUse = status === WORKSTATION_STATUS.IN_USE;
            const isAvailable = status === WORKSTATION_STATUS.AVAILABLE;
            const isMaintenance = status === WORKSTATION_STATUS.MAINTENANCE;
            const graceLeftMs =
              isReserved && booking ? Math.max(0, booking.graceExpiresAt - effectiveNow) : 0;
            const sessionLeftMs =
              isInUse && booking ? Math.max(0, booking.endAt - effectiveNow) : 0;

            return (
              <article
                key={ws.id}
                className={`ws-card ws-card--${status.toLowerCase()} ${
                  isOwnBooking ? 'ws-card--mine' : ''
                }`}
                aria-label={`${ws.id}, ${status.replace('_', ' ')}${isOwnBooking ? ', your booking' : ''}`}
              >
                <div className="ws-card__top">
                  <div className="ws-card__id-group">
                    <h3 className="ws-card__id mono">{ws.id}</h3>
                    {isOwnBooking && <span className="ws-card__mine-tag">YOU</span>}
                  </div>
                  <StatusBadge status={status} compact />
                </div>

                <div className="ws-card__specs">
                  <span>{ws.specsCompact}</span>
                  <span
                    className="ws-card__ups"
                    title={LIBRARY_POLICY.hardware.upsNotice}
                  >
                    ⚡ {LIBRARY_POLICY.hardware.upsShortBadge}
                  </span>
                </div>

                {/* Contextual Body */}
                <div className="ws-card__body">
                  {isAvailable && (
                    <p className="ws-card__hint">
                      Ready to reserve · Up to {LIBRARY_POLICY.sessionLimits.maxDurationMinutes / 60}h
                    </p>
                  )}

                  {isReserved && booking && (
                    <div className="ws-card__booking-info">
                      <span className="ws-card__occupant mono">
                        {isLibrarian || isOwnBooking ? booking.userId : 'Reserved slot'}
                      </span>
                      <span
                        className={`ws-card__timer mono ${
                          graceLeftMs <= 90 * 1000 ? 'ws-card__timer--urgent' : ''
                        }`}
                      >
                        Check-in: {formatCountdownMMSS(graceLeftMs)}
                      </span>
                    </div>
                  )}

                  {isInUse && booking && (
                    <div className="ws-card__booking-info">
                      <span className="ws-card__occupant mono">
                        {isLibrarian || isOwnBooking ? booking.userId : 'Occupied'}
                      </span>
                      <span className="ws-card__timer mono">
                        {formatRemainingDuration(sessionLeftMs)} left · until{' '}
                        {formatTime12h(booking.endAt)}
                      </span>
                    </div>
                  )}

                  {isMaintenance && (
                    <p className="ws-card__maint-reason">
                      {ws.maintenanceReason || 'Temporarily offline for servicing'}
                    </p>
                  )}
                </div>

                {/* Role-Based Actions */}
                <div className="ws-card__actions">
                  {/* Student / Faculty actions */}
                  {!isLibrarian && !isGuest && isAvailable && (
                    <button
                      type="button"
                      className="btn btn-primary btn-card"
                      onClick={() => onOpenBookingModal(ws)}
                    >
                      Book {ws.id}
                    </button>
                  )}

                  {!isLibrarian && !isGuest && isOwnBooking && isReserved && (
                    <div className="ws-card__action-row">
                      <button
                        type="button"
                        className="btn btn-primary btn-card"
                        onClick={() => onCheckIn(booking.id)}
                      >
                        Check In
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-card"
                        onClick={() => onCancel(booking.id)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {!isLibrarian && !isGuest && isOwnBooking && isInUse && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-card"
                      onClick={() => onCancel(booking.id)}
                    >
                      End / Cancel
                    </button>
                  )}

                  {/* Guest read-only action */}
                  {isGuest && isAvailable && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-card"
                      onClick={() => onGuestSelectNotice(ws)}
                    >
                      Request at Desk
                    </button>
                  )}

                  {/* Librarian actions */}
                  {isLibrarian && (
                    <div className="ws-card__admin-actions">
                      {isReserved && booking && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-card"
                            onClick={() => onCheckIn(booking.id)}
                          >
                            Check In Student
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-card"
                            onClick={() => onForceRelease(booking.id, true)}
                          >
                            Release No-Show
                          </button>
                        </>
                      )}

                      {isInUse && booking && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-card"
                          onClick={() => onForceRelease(booking.id, false)}
                        >
                          Force Release
                        </button>
                      )}

                      {isAvailable && (
                        <button
                          type="button"
                          className="btn btn-primary btn-card"
                          onClick={() => onOpenBookingModal(ws)}
                        >
                          Reserve PC
                        </button>
                      )}

                      <button
                        type="button"
                        className={`btn btn-card ${
                          isMaintenance ? 'btn-primary' : 'btn-subtle'
                        }`}
                        onClick={() => {
                          if (isMaintenance) {
                            onToggleMaintenance(ws.id, '');
                          } else {
                            setMaintTarget(ws);
                          }
                        }}
                      >
                        {isMaintenance ? 'Restore PC' : 'Maintenance'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {maintTarget && (
        <MaintenanceReasonModal
          workstation={maintTarget}
          onConfirm={onToggleMaintenance}
          onClose={() => setMaintTarget(null)}
        />
      )}
    </section>
  );
}
