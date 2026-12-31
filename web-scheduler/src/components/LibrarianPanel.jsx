import { useMemo, useState } from 'react';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  buildAuditLogCsv,
} from '../services/schedulerService';
import { formatAuditTimestamp } from '../utils/timeUtils';
import StatusBadge from './StatusBadge';
import './LibrarianPanel.css';

const ACTION_FILTER_OPTIONS = [
  { id: 'ALL', label: 'All Events' },
  { id: AUDIT_ACTIONS.BOOKING_CREATED, label: 'Bookings' },
  { id: AUDIT_ACTIONS.CHECK_IN, label: 'Check-Ins' },
  { id: AUDIT_ACTIONS.BOOKING_CANCELLED, label: 'Cancellations' },
  { id: AUDIT_ACTIONS.NO_SHOW_AUTO_RELEASED, label: 'No-Show Releases' },
  { id: AUDIT_ACTIONS.FORCE_RELEASED, label: 'Force Releases' },
  { id: AUDIT_ACTIONS.CONFLICT_PREVENTED, label: 'Conflicts Prevented' },
  { id: 'MAINTENANCE', label: 'Maintenance' },
];

export default function LibrarianPanel({
  metrics,
  auditLogs,
  clockOffsetMs,
  onSimulatePlusFive,
  onResetDemo,
  onNotify,
}) {
  const [actionFilter, setActionFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      const matchesAction =
        actionFilter === 'ALL'
          ? true
          : actionFilter === 'MAINTENANCE'
            ? entry.action === AUDIT_ACTIONS.MAINTENANCE_ON ||
              entry.action === AUDIT_ACTIONS.MAINTENANCE_OFF
            : entry.action === actionFilter;
      const matchesQuery =
        !q ||
        entry.workstationId.toLowerCase().includes(q) ||
        entry.userId.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q);
      return matchesAction && matchesQuery;
    });
  }, [auditLogs, actionFilter, logSearch]);

  const handleExportCsv = () => {
    const csv = buildAuditLogCsv(filteredLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'aegislab-audit-log.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Exported activity & audit log CSV (aegislab-audit-log.csv).', 'success');
  };

  const offsetMinutes = Math.round((Number(clockOffsetMs) || 0) / 60000);

  return (
    <div className="librarian-panel">
      {/* Analytics KPI Strip */}
      <section className="card" aria-labelledby="admin-analytics-heading">
        <div className="librarian-header">
          <div>
            <h2 id="admin-analytics-heading" className="card-title">
              Librarian Command Center
            </h2>
            <p className="card-subtitle">
              Real-time analytics across all {metrics.total} Digital Library workstations (
              {LIBRARY_POLICY.inventory.firstId}–{LIBRARY_POLICY.inventory.lastId}).
            </p>
          </div>
          <StatusBadge status={metrics.demandLevel.id} />
        </div>

        <div className="admin-kpi-grid" role="region" aria-label="Live occupancy metrics">
          <article className="admin-kpi admin-kpi--accent">
            <span className="admin-kpi__label">Active Occupancy</span>
            <strong className="admin-kpi__value mono">{metrics.occupancyPct}%</strong>
            <span className="admin-kpi__sub">
              {metrics.activeCount} / {metrics.operational} operational PCs
            </span>
          </article>

          <article className="admin-kpi">
            <span className="admin-kpi__label">Available</span>
            <strong className="admin-kpi__value mono">{metrics.available}</strong>
            <span className="admin-kpi__sub">Ready to book</span>
          </article>

          <article className="admin-kpi">
            <span className="admin-kpi__label">In Use</span>
            <strong className="admin-kpi__value mono">{metrics.inUse}</strong>
            <span className="admin-kpi__sub">Checked in</span>
          </article>

          <article className="admin-kpi">
            <span className="admin-kpi__label">Reserved (Grace)</span>
            <strong className="admin-kpi__value mono">{metrics.reserved}</strong>
            <span className="admin-kpi__sub">5-min check-in timer</span>
          </article>

          <article className="admin-kpi">
            <span className="admin-kpi__label">Maintenance</span>
            <strong className="admin-kpi__value mono">{metrics.maintenance}</strong>
            <span className="admin-kpi__sub">Offline servicing</span>
          </article>

          <article className="admin-kpi">
            <span className="admin-kpi__label">No-Shows</span>
            <strong className="admin-kpi__value mono">{metrics.noShowCount}</strong>
            <span className="admin-kpi__sub">Auto/manual released</span>
          </article>
        </div>

        {/* Live Demo Simulation Toolbar */}
        <div className="demo-toolbar" role="region" aria-label="Demo simulation controls">
          <div className="demo-toolbar__info">
            <span className="demo-toolbar__badge">DEMO CONTROLS</span>
            <span className="demo-toolbar__text">
              Test the {LIBRARY_POLICY.sessionLimits.gracePeriodMinutes}-minute no-show
              auto-release engine live.
              {offsetMinutes > 0 && (
                <strong className="mono demo-toolbar__offset">
                  {' '}
                  (Clock offset: +{offsetMinutes} min)
                </strong>
              )}
            </span>
          </div>
          <div className="demo-toolbar__actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSimulatePlusFive}
            >
              Simulate +5 min Grace Expiry
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onResetDemo}
            >
              Reset Demo State
            </button>
          </div>
        </div>
      </section>

      {/* Filterable Activity & Audit Log */}
      <section className="card" aria-labelledby="audit-log-heading">
        <div className="audit-header">
          <div>
            <h2 id="audit-log-heading" className="card-title">
              Activity &amp; Audit Log ({filteredLogs.length})
            </h2>
            <p className="card-subtitle">
              Chronological record of bookings, check-ins, cancellations, maintenance toggles,
              and no-show auto-releases.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            Export CSV
          </button>
        </div>

        <div className="audit-controls">
          <div className="audit-control-group">
            <label htmlFor="audit-action-filter" className="sr-only">
              Filter by event type
            </label>
            <select
              id="audit-action-filter"
              className="audit-select"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              {ACTION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="audit-control-group audit-control-group--grow">
            <label htmlFor="audit-search-input" className="sr-only">
              Search audit log
            </label>
            <input
              id="audit-search-input"
              type="search"
              className="audit-search"
              placeholder="Search PC ID, User ID, or event detail..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="ws-empty" role="status">
            <p className="ws-empty__title">No audit events match your filter</p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setActionFilter('ALL');
                setLogSearch('');
              }}
            >
              Clear Log Filters
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="audit-table">
              <caption className="sr-only">
                AegisLab activity and audit log events
              </caption>
              <thead>
                <tr>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Event</th>
                  <th scope="col">PC ID</th>
                  <th scope="col">User ID</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono audit-cell-time">
                      {formatAuditTimestamp(entry.timestamp)}
                    </td>
                    <td>
                      <span
                        className={`audit-tag audit-tag--${entry.action.toLowerCase()}`}
                      >
                        {AUDIT_ACTION_LABELS[entry.action] || entry.action}
                      </span>
                    </td>
                    <td className="mono audit-cell-strong">{entry.workstationId}</td>
                    <td className="mono">{entry.userId}</td>
                    <td className="audit-cell-detail">{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
