import { FileQuestion, Home, LogIn } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, DentalMarkIcon, LanguageSwitcher } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';

interface NotFoundPageProps {
  embedded?: boolean;
}

export function NotFoundPage({ embedded = false }: NotFoundPageProps) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const content = (
    <Card className="max-w-lg w-full text-center space-y-5 p-8">
      <div className="w-14 h-14 rounded-[14px] bg-clinical-50 border border-clinical-200 text-clinical-700 flex items-center justify-center mx-auto">
        <FileQuestion className="w-7 h-7" />
      </div>

      <div className="space-y-2">
        <Badge variant="neutral" size="xs">
          {t('notFound.code')}
        </Badge>
        <h1 className="text-xl font-bold text-ink-950 tracking-tight">{t('notFound.title')}</h1>
        <p className="text-sm text-ink-500 leading-relaxed">{t('notFound.description')}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {user ? (
          <Link to="/">
            <Button variant="primary" size="sm" leftIcon={<Home className="w-4 h-4" />}>
              {t('notFound.returnHome')}
            </Button>
          </Link>
        ) : (
          <Link to="/login">
            <Button variant="primary" size="sm" leftIcon={<LogIn className="w-4 h-4" />}>
              {t('notFound.returnLogin')}
            </Button>
          </Link>
        )}
      </div>
    </Card>
  );

  if (embedded) {
    return <div className="py-10 px-4 flex items-center justify-center">{content}</div>;
  }

  return (
    <div className="min-h-screen bg-porcelain-50 flex flex-col">
      <header className="bg-cypress-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[9px] bg-clinical-600 flex items-center justify-center text-white">
            <DentalMarkIcon className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm tracking-tight">{t('app.name')}</span>
        </div>
        <LanguageSwitcher variant="compact" />
      </header>
      <main className="flex-1 flex items-center justify-center p-6">{content}</main>
    </div>
  );
}

