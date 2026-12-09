import React from 'react';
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
          className="min-h-screen flex items-center justify-center bg-porcelain-50 p-6"
        >
          <div className="bg-white rounded-[14px] border border-alert-200 p-6 max-w-md w-full space-y-3 shadow-[var(--shadow-surface)]">
            <h1 className="text-lg font-bold text-alert-700">
              {translate(lang, 'common.somethingWentWrong')}
            </h1>
            <p className="text-sm text-ink-700 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="min-h-9 px-4 py-2 rounded-[10px] bg-cypress-900 hover:bg-cypress-800 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {translate(lang, 'common.reloadApp')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
