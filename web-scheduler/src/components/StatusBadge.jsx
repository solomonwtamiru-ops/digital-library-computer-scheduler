import './StatusBadge.css';

const STATUS_CONFIG = {
  AVAILABLE: {
    icon: '✓',
    label: 'Available',
    className: 'aegis-badge--available',
  },
  RESERVED: {
    icon: '◷',
    label: 'Reserved',
    className: 'aegis-badge--reserved',
  },
  IN_USE: {
    icon: '●',
    label: 'In Use',
    className: 'aegis-badge--in-use',
  },
  MAINTENANCE: {
    icon: '⚠',
    label: 'Maintenance',
    className: 'aegis-badge--maintenance',
  },
  NO_SHOW: {
    icon: '!',
    label: 'No-Show',
    className: 'aegis-badge--no-show',
  },
  CANCELLED: {
    icon: '✕',
    label: 'Cancelled',
    className: 'aegis-badge--muted',
  },
  RELEASED: {
    icon: '↺',
    label: 'Released',
    className: 'aegis-badge--muted',
  },
  COMPLETED: {
    icon: '✓',
    label: 'Completed',
    className: 'aegis-badge--muted',
  },
  LOW: {
    icon: '○',
    label: 'Low',
    className: 'aegis-badge--demand-low',
  },
  MODERATE: {
    icon: '◐',
    label: 'Moderate',
    className: 'aegis-badge--demand-moderate',
  },
  HIGH: {
    icon: '◕',
    label: 'High',
    className: 'aegis-badge--demand-high',
  },
  PEAK: {
    icon: '▲',
    label: 'Peak Congestion',
    className: 'aegis-badge--demand-peak',
  },
};

export default function StatusBadge({ status, labelOverride, compact = false }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.AVAILABLE;
  return (
    <span
      className={`aegis-badge ${cfg.className} ${compact ? 'aegis-badge--compact' : ''}`}
    >
      <span className="aegis-badge__icon" aria-hidden="true">
        {cfg.icon}
      </span>
      <span className="aegis-badge__text">{labelOverride || cfg.label}</span>
    </span>
  );
}
