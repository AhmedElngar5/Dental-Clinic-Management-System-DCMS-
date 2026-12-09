import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { DentalMarkIcon } from './ui/Navigation';
import { getActiveLanguage, translate } from '../i18n';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    const lang = getActiveLanguage();
    return {
      hasError: true,
      message: error.message || translate(lang, 'common.unexpectedRenderError')
    };
  }

  render() {
    if (this.state.hasError) {
      const lang = getActiveLanguage();
      return (
        <div
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="min-h-screen flex flex-col bg-porcelain-50"
        >
          <header className="bg-cypress-900 text-white px-5 py-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[9px] bg-clinical-600 flex items-center justify-center text-white">
              <DentalMarkIcon className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight">{translate(lang, 'app.name')}</span>
          </header>

          <main className="flex-1 flex items-center justify-center p-6">
            <div className="bg-white rounded-[16px] border border-alert-200 p-7 max-w-md w-full text-center space-y-4 shadow-[var(--shadow-card)]">
              <div className="w-12 h-12 rounded-[12px] bg-alert-50 border border-alert-200 text-alert-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-alert-50 text-alert-700 border border-alert-200">
                  {translate(lang, 'errorPage.badge')}
                </span>
                <h1 className="text-lg font-bold text-ink-950">
                  {translate(lang, 'common.somethingWentWrong')}
                </h1>
                <p className="text-sm text-ink-500 leading-relaxed">{this.state.message}</p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false, message: '' });
                    window.location.reload();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-9 px-4 py-2 rounded-[10px] bg-clinical-600 hover:bg-clinical-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{translate(lang, 'common.reloadApp')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false, message: '' });
                    window.location.assign('/');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-9 px-4 py-2 rounded-[10px] bg-white hover:bg-porcelain-50 text-ink-900 border border-porcelain-300 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>{translate(lang, 'errorPage.returnHome')}</span>
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }
    return this.props.children;
  }
}
