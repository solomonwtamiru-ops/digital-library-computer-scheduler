import { useEffect, useRef } from 'react';
import sitLogoDark from '../assets/sit-logo-dark.png';
import { LIBRARY_POLICY } from '../config/libraryPolicy';
import './PolicyAboutModal.css';

export default function PolicyAboutModal({ onClose }) {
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
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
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

  return (
    <div
      className="aegis-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="aegis-modal policy-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-modal-title"
      >
        <div className="aegis-modal__header">
          <div className="policy-modal__brand">
            <img
              src={sitLogoDark}
              alt="Shaggar Institute of Technology emblem"
              className="policy-modal__logo"
              width="48"
              height="38"
            />
            <div>
              <p className="aegis-modal__eyebrow">
                Approved Policy &amp; About · Baseline {LIBRARY_POLICY.governance.policyBaselineDate}
              </p>
              <h2 id="policy-modal-title" className="aegis-modal__title">
                {LIBRARY_POLICY.systemName}
              </h2>
              <p className="aegis-modal__subtitle">
                {LIBRARY_POLICY.courseFullName} · {LIBRARY_POLICY.institutionName}
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="aegis-modal__close"
            aria-label="Close approved policy and about modal"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="policy-modal__body">
          {/* Official Trilingual Library Stamp Designation */}
          <section className="policy-stamp-banner" aria-label="Official SIT Library titles">
            <span className="policy-stamp-banner__tag">Official SIT Library Stamp</span>
            <p className="policy-stamp-banner__titles">
              <span>{LIBRARY_POLICY.officialLibraryTitles.EN}</span>
              <span aria-hidden="true"> · </span>
              <span lang="om">{LIBRARY_POLICY.officialLibraryTitles.OM}</span>
              <span aria-hidden="true"> · </span>
              <span lang="am">{LIBRARY_POLICY.officialLibraryTitles.AM}</span>
            </p>
          </section>

          {/* Mission / Project Goal */}
          <section className="policy-section" aria-labelledby="policy-mission-heading">
            <h3 id="policy-mission-heading" className="policy-section__title">
              Project Mission &amp; Goal
            </h3>
            <blockquote className="policy-mission-quote">
              “{LIBRARY_POLICY.missionStatement}”
            </blockquote>
          </section>

          {/* Q1–Q5 Baseline */}
          <section className="policy-section" aria-labelledby="policy-baseline-heading">
            <h3 id="policy-baseline-heading" className="policy-section__title">
              Approved Operational Baseline (Q1–Q5)
            </h3>
            <dl className="policy-dl">
              <div>
                <dt>Q1 · Room / Zone</dt>
                <dd>{LIBRARY_POLICY.roomZone}</dd>
              </div>
              <div>
                <dt>Q1 · Workstation Inventory</dt>
                <dd className="mono">
                  {LIBRARY_POLICY.inventory.totalWorkstations} Desktop Computers (
                  {LIBRARY_POLICY.inventory.firstId} – {LIBRARY_POLICY.inventory.lastId})
                </dd>
              </div>
              <div>
                <dt>Q1 · OS &amp; Hardware Specs</dt>
                <dd>{LIBRARY_POLICY.hardware.specsFull}</dd>
              </div>
              <div>
                <dt>Q1 · UPS / Backup Power</dt>
                <dd>{LIBRARY_POLICY.hardware.upsLabel} (save work frequently)</dd>
              </div>
              <div>
                <dt>Q2 · Daily Operating Hours</dt>
                <dd className="mono">
                  {LIBRARY_POLICY.operatingHours.display}
                  <span className="policy-dd-sub">
                    {LIBRARY_POLICY.operatingHours.scheduleScope}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Q3 · Maximum Session Duration</dt>
                <dd className="mono">{LIBRARY_POLICY.sessionLimits.maxDurationLabel}</dd>
              </div>
              <div>
                <dt>Q4 · No-Show Grace Period</dt>
                <dd className="mono">
                  {LIBRARY_POLICY.sessionLimits.gracePeriodMinutes} minutes
                </dd>
              </div>
              <div>
                <dt>Q5 · Peak Congestion Windows</dt>
                <dd>
                  “{LIBRARY_POLICY.peakDemandPolicy.stakeholderNote}” (Dynamic)
                </dd>
              </div>
            </dl>
          </section>

          {/* Q6 Mandatory Rules */}
          <section className="policy-section" aria-labelledby="policy-rules-heading">
            <h3 id="policy-rules-heading" className="policy-section__title">
              Q6 · Mandatory Operational Rules
            </h3>
            <ol className="policy-rules-list">
              {LIBRARY_POLICY.mandatoryRules.map((rule) => (
                <li
                  key={rule.id}
                  className={rule.emphasized ? 'policy-rules-item--emphasized' : ''}
                >
                  <strong>{rule.title}.</strong> {rule.detail}
                </li>
              ))}
            </ol>
          </section>

          {/* Section A & Official Sign-Off */}
          <section className="policy-section" aria-labelledby="policy-gov-heading">
            <h3 id="policy-gov-heading" className="policy-section__title">
              Governance &amp; Official Sign-Off
            </h3>
            <div className="policy-gov-grid">
              <div className="policy-gov-card">
                <span className="policy-gov-card__label">Reviewed By</span>
                <span className="policy-gov-card__name">
                  {LIBRARY_POLICY.governance.reviewedBy}
                </span>
                <span className="policy-gov-card__role">
                  {LIBRARY_POLICY.governance.reviewedStatus}
                </span>
              </div>
              <div className="policy-gov-card">
                <span className="policy-gov-card__label">Approved By</span>
                <span className="policy-gov-card__name">
                  {LIBRARY_POLICY.governance.approvedBy}
                </span>
                <span className="policy-gov-card__role">
                  {LIBRARY_POLICY.governance.approvedByRole} ·{' '}
                  {LIBRARY_POLICY.governance.approvedStatus}
                </span>
              </div>
              <div className="policy-gov-card">
                <span className="policy-gov-card__label">Policy Baseline Date</span>
                <span className="policy-gov-card__name mono">
                  {LIBRARY_POLICY.governance.policyBaselineDate}
                </span>
              </div>
            </div>
          </section>

          {/* CS 2010 Project Team */}
          <section className="policy-section" aria-labelledby="policy-team-heading">
            <h3 id="policy-team-heading" className="policy-section__title">
              {LIBRARY_POLICY.courseCode} Project Team
            </h3>
            <ul className="policy-team-list">
              {LIBRARY_POLICY.projectTeam.map((member) => (
                <li key={member.id} className="policy-team-item">
                  <span className="policy-team-item__name">{member.name}</span>
                  <span className="policy-team-item__id mono">{member.id}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="aegis-modal__footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
