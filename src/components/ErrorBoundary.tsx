import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { recordEvoError } from '../lib/evoWatcher.ts';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
    recordEvoError(
      'react.boundary',
      error?.message || 'Unexpected panel crash',
      this.props.fallbackTitle || errorInfo?.componentStack?.slice(0, 120) || 'panel'
    );
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 m-2 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 rounded-lg text-xs space-y-2">
          <div className="flex items-center gap-2 text-red-800 dark:text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{this.props.fallbackTitle || 'This section ran into a hiccup'}</span>
          </div>
          <p className="text-red-700 dark:text-red-300 leading-relaxed">
            Your saved files and notes are safe. This issue has been logged in{' '}
            <span className="font-semibold">Library → Undo &amp; Error Log</span> so you can review
            or restore a checkpoint if needed.
          </p>
          <p className="text-red-600/90 dark:text-red-400/90 font-mono text-[11px] break-words">
            {this.props.fallbackTitle ? `${this.props.fallbackTitle}: ` : ''}
            {this.state.error?.message || 'Unknown render failure.'}
          </p>
          <div className="pt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded font-medium text-xs transition-colors min-h-[36px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 bg-stone-200 dark:bg-zinc-700 hover:bg-stone-300 dark:hover:bg-zinc-600 text-stone-800 dark:text-zinc-200 rounded font-medium text-xs transition-colors min-h-[36px]"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
