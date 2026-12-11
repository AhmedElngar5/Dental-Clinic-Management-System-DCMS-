import { ArrowLeft, Home, ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type { RoleName } from '../types/api';

const ROLE_KEYS: Record<RoleName, TranslationKey> = {
  Admin: 'roles.Admin',
  Receptionist: 'roles.Receptionist',
  Doctor: 'roles.Doctor',
  Accountant: 'roles.Accountant',
  Patient: 'roles.Patient'
};

export function AccessDeniedPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <div className="py-10 px-4 flex items-center justify-center">
      <Card className="max-w-lg w-full text-center space-y-5 p-8">
        <div className="w-14 h-14 rounded-[14px] bg-alert-50 border border-alert-200 text-alert-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <Badge variant="danger" size="xs">
            {t('accessDenied.code')}
          </Badge>
          <h1 className="text-xl font-bold text-ink-950 tracking-tight">
            {t('accessDenied.title')}
          </h1>
          <p className="text-sm text-ink-500 leading-relaxed">{t('accessDenied.description')}</p>
        </div>

        {user && (
          <div className="p-3.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200 space-y-1.5 text-xs">
            <div className="text-ink-700 font-semibold">
              {t('accessDenied.signedInAs', { name: user.fullName })}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-ink-500">{t('accessDenied.activeRoles')}:</span>
              {user.roles.map((r) => (
                <Badge key={r} variant="primary" size="xs">
                  {t(ROLE_KEYS[r])}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link to="/">
            <Button variant="primary" size="sm" leftIcon={<Home className="w-4 h-4" />}>
              {t('accessDenied.returnHome')}
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="w-4 h-4 rtl:rotate-180" />}
            onClick={() => navigate(-1)}
          >
            {t('accessDenied.goBack')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
