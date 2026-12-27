import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { getActiveLanguage, translate } from '../i18n';
import { Button } from './ui/Button';
import { DentalMarkIcon } from './ui/Navigation';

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
      message: import.meta.env.DEV
        ? error.message || translate(lang, 'common.unexpectedRenderError')
        : translate(lang, 'common.unexpectedRenderError')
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
            <span className="font-bold text-sm ltr:tracking-tight">
              {translate(lang, 'app.name')}
            </span>
          </header>

          <main className="flex-1 flex items-center justify-center p-6">
            <div className="bg-white rounded-[16px] border border-alert-200 p-7 max-w-md w-full text-center space-y-4 shadow-[var(--shadow-card)]">
              <div className="w-12 h-12 rounded-[12px] bg-alert-50 border border-alert-200 text-alert-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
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
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={() => {
                    this.setState({ hasError: false, message: '' });
                    window.location.reload();
                  }}
                >
                  {translate(lang, 'common.reloadApp')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Home className="w-3.5 h-3.5" />}
                  onClick={() => {
                    this.setState({ hasError: false, message: '' });
                    window.location.assign('/');
                  }}
                >
                  {translate(lang, 'errorPage.returnHome')}
                </Button>
              </div>
            </div>
          </main>
        </div>
      );
    }
    return this.props.children;
  }
}
