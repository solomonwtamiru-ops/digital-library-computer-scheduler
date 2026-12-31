import './ToastContainer.css';

const TOAST_META = {
  success: { icon: '✓', label: 'Success', role: 'status', live: 'polite' },
  info: { icon: 'i', label: 'Notice', role: 'status', live: 'polite' },
  warning: { icon: '⚠', label: 'Alert', role: 'status', live: 'polite' },
  error: { icon: '!', label: 'Error', role: 'alert', live: 'assertive' },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-label="Notifications">
      {toasts.map((toast) => {
        const meta = TOAST_META[toast.type] || TOAST_META.info;
        return (
          <div
            key={toast.id}
            className={`toast toast--${toast.type || 'info'}`}
            role={meta.role}
            aria-live={meta.live}
            aria-atomic="true"
          >
            <span className="toast__icon" aria-hidden="true">
              {meta.icon}
            </span>
            <div className="toast__body">
              <span className="sr-only">{meta.label}: </span>
              <p className="toast__message">{toast.message}</p>
            </div>
            <button
              type="button"
              className="toast__close"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
