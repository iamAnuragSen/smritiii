import { AlertTriangle, RotateCcw } from './FreehandIcons';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something went wrong while loading your tracker.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error && typeof parsed.error === 'string') {
        if (parsed.error.includes('Quota exceeded')) {
          readable = 'Daily cloud database quota reached. Quota resets at midnight Pacific.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-canvas p-6">
          <div className="w-full max-w-md rounded-xl border border-edge bg-surface p-6">
            <div className="flex items-center gap-3 text-label notice">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h1 className="text-base font-semibold text-label">Unable to display workspace</h1>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-label">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-action-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emphasis"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload tracker
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
