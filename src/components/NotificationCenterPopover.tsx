import { Check, X, AlertTriangle, Bell, CalendarClock } from './FreehandIcons';
import type { InAppNotification } from '../types/jobEntry';

interface NotificationCenterPopoverProps {
  open: boolean;
  notifications: InAppNotification[];
  onClose: () => void;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  onOpenItem: (notification: InAppNotification) => void;
}

export function NotificationCenterPopover({
  open,
  notifications,
  onClose,
  onDismiss,
  onDismissAll,
  onOpenItem,
}: NotificationCenterPopoverProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Notification Center"
        className="absolute top-16 right-4 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-edge bg-surface shadow-lg sm:right-6 lg:right-8"
      >
        <div className="flex items-center justify-between border-b border-edge px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-label" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-label">Notifications</h2>
            <span className="font-mono text-xs text-secondary tabular-nums">
              {notifications.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onDismissAll}
                className="text-xs font-medium text-emphasis hover:underline"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded-md p-1 text-secondary hover:bg-tint hover:text-label"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[60vh] divide-y divide-divider overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Check className="mx-auto h-5 w-5 text-emphasis" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-label">All caught up</p>
              <p className="mt-0.5 text-xs text-secondary">
                No overdue follow-ups, escalations, or aging blockers.
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              const Icon =
                n.severity === 'urgent'
                  ? AlertTriangle
                  : n.kind === 'eta_soon'
                    ? CalendarClock
                    : Bell;
              const iconColor =
                n.severity === 'urgent'
                  ? 'text-label notice'
                  : n.severity === 'warning'
                    ? 'text-label notice'
                    : 'text-emphasis';

              return (
                <div
                  key={n.id}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-tint"
                >
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => {
                      onOpenItem(n);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-xs font-semibold text-label">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-label">{n.detail}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(n.id)}
                    aria-label="Dismiss notification"
                    title="Dismiss"
                    className="shrink-0 rounded p-1 text-secondary hover:bg-tint hover:text-label"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
