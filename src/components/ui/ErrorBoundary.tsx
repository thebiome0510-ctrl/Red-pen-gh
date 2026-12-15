import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  clearModuleReloadGuard,
  forceFreshReload,
  isModuleLoadError,
} from '../../utils/retryImport';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Changing this key automatically clears inline boundary errors (e.g. switching tabs). */
  resetKey?: string;
  /** Compact mode renders inside AuthenticatedShell instead of taking over the full screen. */
  inline?: boolean;
  /** Optional dismiss handler when used around lazy modals so users can close cleanly offline. */
  onDismiss?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isModuleError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', isModuleError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const moduleErr = isModuleLoadError(error);
    let friendly = error.message || 'An unexpected error occurred.';

    if (moduleErr) {
      friendly =
        'This view could not finish downloading — usually from a brief network dip or a fresh RedPen GH update. Your signed-in session and scripts are safe.';
    } else {
      try {
        const parsed = JSON.parse(error.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access error (${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'collection'}): ${parsed.error}`;
        }
      } catch {
        // Keep plain message
      }
    }

    return { hasError: true, message: friendly, isModuleError: moduleErr };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '', isModuleError: false });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RedPen GH ErrorBoundary caught:', error, info);
  }

  private handleReload = () => {
    clearModuleReloadGuard();
    forceFreshReload();
  };

  private handleRetryInline = () => {
    this.setState({ hasError: false, message: '', isModuleError: false });
  };

  private handleDismiss = () => {
    this.setState({ hasError: false, message: '', isModuleError: false });
    this.props.onDismiss?.();
  };

  render() {
    if (this.state.hasError) {
      const containerClass = this.props.onDismiss
        ? 'fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4'
        : this.props.inline
          ? 'min-h-[45vh] flex items-center justify-center p-4'
          : 'min-h-dvh bg-slate-50 flex items-center justify-center p-4';

      return (
        <div className={containerClass} role={this.props.onDismiss ? 'dialog' : undefined} aria-modal={this.props.onDismiss ? true : undefined}>
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                <svg
                  className="w-5 h-5 text-[#DC2626]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
              </div>
              <div>
                <h1 className="text-base font-extrabold text-[#0F1D3A]">
                  {this.state.isModuleError
                    ? 'Connection dip or app update'
                    : 'Something went wrong'}
                </h1>
                <p className="text-xs text-slate-500">
                  {this.state.isModuleError
                    ? 'A page module failed to download.'
                    : 'RedPen GH caught a runtime or permission error.'}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 break-words leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              {this.props.inline && (
                <button
                  type="button"
                  onClick={this.handleRetryInline}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F1D3A] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Try loading again</span>
                </button>
              )}
              {this.props.onDismiss && (
                <button
                  type="button"
                  onClick={this.handleDismiss}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Close</span>
                </button>
              )}
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                <span>Reload RedPen GH</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
