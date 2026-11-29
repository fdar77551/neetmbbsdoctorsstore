import React from 'react';
import { AlertTriangle, ArrowLeft, Home, RefreshCw, ShieldAlert } from 'lucide-react';
import { reportSiteError } from '../lib/errorReporter';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: string;
  userEmail?: string | null;
  onGoBack?: () => void;
  onGoHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  reportedId: string | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  declare state: ErrorBoundaryState;
  declare setState: (nextState: Partial<ErrorBoundaryState>) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      reportedId: null
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.',
      reportedId: null
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.scope !== this.props.scope) {
      this.setState({ hasError: false, errorMessage: '', reportedId: null });
    }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const report = reportSiteError({
      category: 'runtime_crash',
      title: `Page Error in ${this.props.scope || 'Application'}`,
      message: error?.message || 'Unexpected UI runtime error',
      details: `${error?.stack || ''}\n${errorInfo?.componentStack || ''}`.slice(0, 1500),
      screen: this.props.scope || 'root',
      userEmail: this.props.userEmail
    });
    this.setState({ reportedId: report.id });
  }

  handleRecover = (action: 'back' | 'home' | 'reload') => {
    this.setState({ hasError: false, errorMessage: '', reportedId: null });
    if (action === 'back' && this.props.onGoBack) {
      this.props.onGoBack();
    } else if (action === 'home' && this.props.onGoHome) {
      this.props.onGoHome();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[65vh] w-full flex items-center justify-center p-4 bg-slate-50 font-['Plus_Jakarta_Sans',sans-serif]">
          <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 shadow-xl p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-slate-900 font-['Outfit',sans-serif]">
                Something went wrong on this screen
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {this.state.errorMessage || 'We hit a temporary glitch while rendering this view.'}
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-left flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] text-amber-900 leading-relaxed">
                <span className="font-bold block">Admin Automatically Notified</span>
                This error has been logged for the site administrator so it can be fixed quickly.
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {this.props.onGoBack && (
                <button
                  type="button"
                  onClick={() => this.handleRecover('back')}
                  className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Go Back</span>
                </button>
              )}

              {this.props.onGoHome && (
                <button
                  type="button"
                  onClick={() => this.handleRecover('home')}
                  className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-black rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Return Home</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => this.handleRecover('reload')}
                className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
