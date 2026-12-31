import { useEffect, useMemo, useState } from 'react';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import {
  buildDateStripDays,
  fetchLibraryAnalytics,
  getAnalyticsCsvDownloadUrl,
} from '../services/advisorAnalyticsService';
import { USER_ROLES } from '../utils/authSecurity';
import StatusBadge from './StatusBadge';
import './LibraryAnalytics.css';

function HourlyDemandSvgChart({ hourlyDemandCurve, maxHourCount }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 760;
  const height = 240;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 22;
  const padBottom = 42;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const barStep = chartW / hourlyDemandCurve.length;
  const barW = Math.max(12, Math.floor(barStep * 0.64));
  const yCeiling = Math.max(4, maxHourCount + 1);
  const yTicks = [0, Math.ceil(yCeiling / 2), yCeiling];

  const activePoint =
    hoveredIdx !== null ? hourlyDemandCurve[hoveredIdx] : null;

  return (
    <div className="svg-chart-wrap">
      <div className="svg-tooltip-bar" aria-live="polite">
        {activePoint ? (
          <span>
            <strong className="mono">{activePoint.intlLabel}</strong> ({activePoint.ethLabel})
            <span aria-hidden="true"> · </span>
            <strong className="mono">{activePoint.activeCount}</strong> booking(s) (
            <span className="mono">{activePoint.utilizationPct}%</span>)
            {activePoint.isPeak && (
              <span className="svg-peak-tag"> · LIVE PEAK WINDOW</span>
            )}
          </span>
        ) : (
          <span className="svg-tooltip-muted">
            Hover or focus any bar to view International &amp; Ethiopian time details.
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="analytics-svg"
        role="img"
        aria-label="21-hour workstation demand bar chart from 9:00 AM to 6:00 AM"
      >
        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((tick) => {
          const y = padTop + chartH - (tick / yCeiling) * chartH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1f4d54"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                className="svg-axis-label"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* 21 Hourly Vertical Bars */}
        {hourlyDemandCurve.map((pt, idx) => {
          const barH =
            pt.activeCount > 0 ? Math.max(6, (pt.activeCount / yCeiling) * chartH) : 3;
          const x = padLeft + idx * barStep + (barStep - barW) / 2;
          const y = padTop + chartH - barH;
          const isHovered = hoveredIdx === idx;
          const fill = pt.isPeak
            ? '#FE5823'
            : pt.activeCount > 0
              ? '#0D4853'
              : '#134249';
          const barStroke = isHovered
            ? '#ffffff'
            : !pt.isPeak && pt.activeCount > 0
              ? '#2f96a4'
              : 'none';

          return (
            <g
              key={pt.hour24}
              tabIndex={0}
              role="button"
              aria-label={`${pt.intlLabel} (${pt.ethLabel}): ${pt.activeCount} active bookings, ${pt.utilizationPct}% utilization${pt.isPeak ? ', live peak' : ''}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              className="svg-bar-group"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx="4"
                fill={fill}
                stroke={barStroke}
                strokeWidth={barStroke === 'none' ? '0' : '1.5'}
              >
                <title>
                  {`${pt.intlLabel} (${pt.ethLabel}): ${pt.activeCount} booking(s) · ${pt.utilizationPct}%`}
                </title>
              </rect>

              {pt.activeCount > 0 && (
                <text
                  x={x + barW / 2}
                  y={y - 5}
                  textAnchor="middle"
                  className="svg-bar-val"
                >
                  {pt.activeCount}
                </text>
              )}

              <text
                x={x + barW / 2}
                y={height - 20}
                textAnchor="middle"
                className={`svg-x-label ${pt.isPeak ? 'svg-x-label--peak' : ''}`}
              >
                {pt.shortIntl}
              </text>
            </g>
          );
        })}
      </svg>

      <p className="svg-caption">
        Peak windows are computed dynamically from student activity (Policy Q5). Orange bars
        indicate current peak demand hours.
      </p>
    </div>
  );
}

function StatusDonutSvgChart({ statusBreakdown, totalWorkstations, occupancyPct }) {
  const size = 200;
  const cx = 100;
  const cy = 100;
  const radius = 72;
  const strokeW = 24;
  const circumference = 2 * Math.PI * radius;

  const { segments } = statusBreakdown
    .filter((s) => s.count > 0)
    .reduce(
      (acc, item) => {
        const fraction = totalWorkstations > 0 ? item.count / totalWorkstations : 0;
        const dashLength = fraction * circumference;
        const dashOffset = -acc.cumulative * circumference;
        return {
          cumulative: acc.cumulative + fraction,
          segments: [...acc.segments, { ...item, dashLength, dashOffset }],
        };
      },
      { cumulative: 0, segments: [] },
    );

  return (
    <div className="donut-layout">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="donut-svg"
        role="img"
        aria-label={`Workstation status breakdown across ${totalWorkstations} PCs: ${statusBreakdown
          .map((s) => `${s.label} ${s.count}`)
          .join(', ')}`}
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#082529"
          strokeWidth={strokeW}
        />
        {segments.map((seg) => (
          <circle
            key={seg.status}
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth={strokeW}
            strokeDasharray={`${seg.dashLength} ${circumference}`}
            strokeDashoffset={seg.dashOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
          >
            <title>{`${seg.label}: ${seg.count} PCs (${seg.pct}%)`}</title>
          </circle>
        ))}

        <text x={cx} y={cy - 4} textAnchor="middle" className="donut-center-num">
          {totalWorkstations} PCs
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" className="donut-center-sub">
          {occupancyPct}% active
        </text>
      </svg>

      <ul className="donut-legend" aria-label="Status counts">
        {statusBreakdown.map((item) => (
          <li key={item.status} className="donut-legend__item">
            <span className="donut-legend__left">
              <span
                className="donut-legend__dot"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
            <span className="donut-legend__right mono">
              {item.count} ({item.pct}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function LibraryAnalytics({
  schedulerState,
  effectiveNow,
  currentUser,
  onNotify,
}) {
  const days = useMemo(() => buildDateStripDays(effectiveNow, 10), [effectiveNow]);
  const [dateKey, setDateKey] = useState(() => days[0].key);
  const [analytics, setAnalytics] = useState(null);

  const isLibrarian = currentUser?.role === USER_ROLES.COORDINATOR;

  useEffect(() => {
    let cancelled = false;
    fetchLibraryAnalytics({ dateKey }).then((data) => {
      if (!cancelled) {
        setAnalytics(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [schedulerState.bookings, schedulerState.workstations, schedulerState.auditLogs, dateKey]);

  const handleExportCsv = () => {
    if (!analytics) return;
    const link = document.createElement('a');
    link.href = getAnalyticsCsvDownloadUrl(analytics.dateKey);
    link.setAttribute('download', `aegislab-analytics-${analytics.dateKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify?.('Downloading AegisLab analytics CSV report from Java backend.', 'success');
  };

  if (!analytics) {
    return (
      <div className="analytics-view">
        <section className="card">
          <h2 className="card-title">Live Library Analytics Dashboard</h2>
          <p className="card-subtitle">
            Loading live analytics from Java JDK AnalyticsService (`http://localhost:8080/api/analytics`)...
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="analytics-view">
      {/* Header & Date Scope */}
      <section className="card analytics-header-card" aria-labelledby="analytics-title">
        <div className="analytics-header-row">
          <div>
            <div className="analytics-title-row">
              <h2 id="analytics-title" className="card-title">
                Live Library Analytics Dashboard
              </h2>
              {!isLibrarian && (
                <span className="insights-readonly-pill">Live Lab Insights (Read-Only)</span>
              )}
            </div>
            <p className="card-subtitle">
              Real-time occupancy, 21-hour demand curve ({LIBRARY_POLICY.operatingHours.display}),
              and 26-PC utilization driven by live storage state.
            </p>
          </div>

          <div className="analytics-header-actions">
            <label htmlFor="analytics-date-select" className="sr-only">
              Select analytics date
            </label>
            <select
              id="analytics-date-select"
              className="analytics-date-select"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
            >
              {days.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.weekday} · {d.gregorian} ({d.ethiopian})
                </option>
              ))}
            </select>

            {isLibrarian && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleExportCsv}
              >
                Export CSV Report
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Row 1 — 4 KPI Cards */}
      <section className="analytics-kpi-grid" aria-label="Analytics key metrics">
        <article className="card analytics-kpi">
          <div className="analytics-kpi__top">
            <span className="analytics-kpi__label">Live Occupancy Rate</span>
            <StatusBadge status={analytics.kpi.demandId} compact />
          </div>
          <strong className="analytics-kpi__val mono">{analytics.kpi.occupancyPct}%</strong>
          <span className="analytics-kpi__sub">
            {analytics.kpi.activeSessions} of {analytics.totalWorkstations} PCs active ·{' '}
            {analytics.kpi.totalBookingsToday} bookings on day
          </span>
        </article>

        <article className="card analytics-kpi">
          <span className="analytics-kpi__label">Check-In Compliance (5-min grace)</span>
          <strong className="analytics-kpi__val mono">
            {analytics.kpi.checkInCompliancePct}%
          </strong>
          <span className="analytics-kpi__sub">
            {analytics.kpi.checkedInCount} checked in · {analytics.kpi.noShowCount} no-show
            auto-released
          </span>
        </article>

        <article className="card analytics-kpi">
          <span className="analytics-kpi__label">Avg Session Length</span>
          <strong className="analytics-kpi__val mono">
            {analytics.kpi.avgSessionLabel}
          </strong>
          <span className="analytics-kpi__sub">
            Policy cap: 4 hrs · {analytics.kpi.maintenanceCount} PC(s) in maintenance
          </span>
        </article>

        <article className="card analytics-kpi analytics-kpi--highlight">
          <span className="analytics-kpi__label">Prevented Conflicts &amp; Free PCs</span>
          <strong className="analytics-kpi__val mono">
            {analytics.kpi.preventedConflictsCount} caught
          </strong>
          <span className="analytics-kpi__sub">
            {analytics.kpi.availableCount} / {analytics.totalWorkstations} PCs available ·{' '}
            {analytics.kpi.forceReleaseCount} force releases
          </span>
        </article>
      </section>

      {/* Row 2 — Two Zero-Dependency Responsive SVG Charts */}
      <section className="analytics-charts-grid" aria-label="Demand and status charts">
        <article className="card chart-card">
          <div className="chart-card__head">
            <h3 className="chart-card__title">
              21-Hour Demand &amp; Peak Congestion ({LIBRARY_POLICY.operatingHours.display})
            </h3>
            <span className="chart-card__meta">{analytics.dateLabel}</span>
          </div>
          <HourlyDemandSvgChart
            hourlyDemandCurve={analytics.hourlyDemandCurve}
            maxHourCount={analytics.maxHourCount}
          />
        </article>

        <article className="card chart-card">
          <div className="chart-card__head">
            <h3 className="chart-card__title">26-PC Status Breakdown</h3>
            <span className="chart-card__meta">Live Digital Library</span>
          </div>
          <StatusDonutSvgChart
            statusBreakdown={analytics.statusBreakdown}
            totalWorkstations={analytics.totalWorkstations}
            occupancyPct={analytics.kpi.occupancyPct}
          />
        </article>
      </section>

      {/* Row 3 — 26-PC Utilization Heatmap & Ranking */}
      <section className="card" aria-labelledby="heatmap-heading">
        <div className="heatmap-head">
          <div>
            <h3 id="heatmap-heading" className="chart-card__title">
              Workstation Utilization Matrix (PC-01 – PC-26)
            </h3>
            <p className="card-subtitle">
              Per-station booking frequency and hours booked against the 21-hour daily window.
            </p>
          </div>
        </div>

        <div className="heatmap-grid">
          {analytics.workstationUtilization.map((ws) => {
            const levelClass = ws.maintenance
              ? 'heatmap-cell--maint'
              : ws.bookedMinutes >= 180
                ? 'heatmap-cell--hot'
                : ws.bookedMinutes > 0
                  ? 'heatmap-cell--warm'
                  : 'heatmap-cell--idle';
            return (
              <div
                key={ws.id}
                className={`heatmap-cell ${levelClass}`}
                title={`${ws.id} (${ws.zone}): ${ws.bookingCount} bookings · ${ws.bookedHours}h (${ws.utilizationPct}%)`}
              >
                <span className="heatmap-cell__id mono">{ws.id}</span>
                <span className="heatmap-cell__hrs mono">
                  {ws.maintenance ? 'Maint.' : `${ws.bookedHours}h`}
                </span>
                <span className="heatmap-cell__cnt">
                  {ws.bookingCount} {ws.bookingCount === 1 ? 'use' : 'uses'}
                </span>
              </div>
            );
          })}
        </div>

        <div className="ranking-grid">
          <div className="ranking-box">
            <h4 className="ranking-box__title">Top Utilized Workstations</h4>
            {analytics.topBusy.length === 0 ? (
              <p className="ranking-box__empty">No active bookings recorded yet.</p>
            ) : (
              <ul className="ranking-list">
                {analytics.topBusy.map((w) => (
                  <li key={w.id} className="ranking-list__item">
                    <span className="mono">{w.id}</span>
                    <span className="mono">
                      {w.bookedHours}h ({w.bookingCount} bookings)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="ranking-box">
            <h4 className="ranking-box__title">Least Utilized / Idle Operational PCs</h4>
            <ul className="ranking-list">
              {analytics.underused.map((w) => (
                <li key={w.id} className="ranking-list__item">
                  <span className="mono">{w.id}</span>
                  <span className="mono">
                    {w.bookedHours}h ({w.currentStatus})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
