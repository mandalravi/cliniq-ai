/**
 * Global React Error Boundary for Firestore Permission & Runtime Diagnostics.
 *
 * Feature Overview:
 * Catches unhandled React rendering and Firestore listener errors across the ClinIQ AI
 * workspace, parses structured `FirestoreErrorInfo` JSON payloads produced by
 * `handleFirestoreError()`, and presents a calm clinical recovery screen with clear
 * diagnostic context and a one-click reload action.
 *
 * Use Cases:
 * 1. Firestore Security Rule Diagnostics: Surfacing structured `operationType` and
 *    `path` details if an unexpected permission denial occurs.
 * 2. Graceful Workspace Recovery: Preventing blank screens on transient runtime faults.
 */

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { APP_CONFIG } from '../config/appConfig';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  operationType?: string;
  path?: string | null;
}

/**
 * Class-based React ErrorBoundary wrapping the ClinIQ AI application tree.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  /**
   * Derives structured display state from an uncaught rendering or Firestore error.
   *
   * @param error - Thrown Error instance.
   * @returns Updated ErrorBoundaryState.
   */
  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && typeof parsed.error === 'string') {
        return {
          hasError: true,
          message: parsed.error,
          operationType: parsed.operationType,
          path: parsed.path,
        };
      }
    } catch {
      // Non-JSON standard error message
    }
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  /**
   * Logs caught component errors for diagnostics.
   *
   * @param error - Error instance.
   * @param errorInfo - React component stack trace.
   */
  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[ClinIQ AI ErrorBoundary]', error.message, errorInfo.componentStack);
  }

  /**
   * Resets boundary state and reloads the current workspace view.
   */
  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="bg-[#0F172A] text-slate-200 px-4 py-1.5 text-xs tracking-wide text-center">
          {APP_CONFIG.guardrails.conceptNotice}
        </div>
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-7 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h1 className="text-base font-bold text-[#0F172A]">
                  Workspace Request Interrupted
                </h1>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>

            {(this.state.operationType || this.state.path) && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-600 space-y-1">
                {this.state.operationType && (
                  <div>Operation: {this.state.operationType}</div>
                )}
                {this.state.path && <div>Path: {this.state.path}</div>}
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Return to Workspace</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
