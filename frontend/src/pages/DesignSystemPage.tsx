import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FilePlus2,
  Layers,
  Plus,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Users
} from 'lucide-react';
import {
  Alert,
  AppointmentStatusBadge,
  Badge,
  BREAKPOINTS,
  Breadcrumb,
  Button,
  Card,
  CardHeader,
  Checkbox,
  CodePill,
  COLORS,
  ConfirmReasonModal,
  DataTableContainer,
  EmptyState,
  FormField,
  IconButton,
  Input,
  InvoiceStatusBadge,
  LanguageSwitcher,
  LAYOUT,
  LoadingState,
  MedicalSafetyBanner,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  Select,
  SPACING,
  StatCard,
  TabBar,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableLoadingRow,
  TableRow,
  Textarea,
  ToothBadge,
  TopContextBar
} from '../components/ui';
import { useLanguage } from '../i18n';

type ShowcaseTab = 'foundations' | 'controls' | 'data' | 'overlays';

const SAMPLE_ROWS = [
  {
    code: 'PAT-0001',
    nameEn: 'Nadia Hassan',
    nameAr: 'نادية حسن',
    tooth: 16,
    surface: 'MO',
    procedureEn: 'Composite Filling (2 Surfaces)',
    procedureAr: 'حشو تجميلي (سطحين)',
    appointmentStatus: 4,
    invoiceStatus: 4,
    amount: 1200
  },
  {
    code: 'PAT-0002',
    nameEn: 'Omar Mansour',
    nameAr: 'عمر منصور',
    tooth: 46,
    surface: 'MOD',
    procedureEn: 'Root Canal Treatment (Molar)',
    procedureAr: 'علاج عصب ضرس خلفي',
    appointmentStatus: 3,
    invoiceStatus: 3,
    amount: 3450
  },
  {
    code: 'PAT-0003',
    nameEn: 'Salma El-Sayed',
    nameAr: 'سلمى السيد',
    tooth: 21,
    surface: 'I',
    procedureEn: 'Zirconia Crown Preparation',
    procedureAr: 'تحضير طربوش زيركون',
    appointmentStatus: 2,
    invoiceStatus: 2,
    amount: 4800
  },
  {
    code: 'PAT-0004',
    nameEn: 'Karim Fathy',
    nameAr: 'كريم فتحي',
    tooth: 38,
    surface: null,
    procedureEn: 'Surgical Impacted Extraction',
    procedureAr: 'خلع جراحي لضرس عقل مدفون',
    appointmentStatus: 1,
    invoiceStatus: 1,
    amount: 2100
  }
];

const SAMPLE_TIMESTAMP = '2026-12-09T14:30:00Z';

export function DesignSystemPage() {
  const {
    lang,
    locale,
    t,
    formatDate,
    formatTime,
    formatNumber,
    formatCurrency,
    formatPercent
  } = useLanguage();

  const [activeTab, setActiveTab] = useState<ShowcaseTab>('foundations');
  const [searchValue, setSearchValue] = useState('');
  const [buttonLoading, setButtonLoading] = useState(false);
  const [showDismissibleAlert, setShowDismissibleAlert] = useState(true);
  const [tableMode, setTableMode] = useState<'populated' | 'loading' | 'empty'>('populated');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [reasonModalOpen, setReasonModalOpen] = useState(false);
  const [lastReason, setLastReason] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(true);

  const isAr = lang === 'ar';

  const filteredRows = SAMPLE_ROWS.filter((row) => {
    if (!searchValue.trim()) return true;
    const q = searchValue.trim().toLowerCase();
    return (
      row.code.toLowerCase().includes(q) ||
      row.nameEn.toLowerCase().includes(q) ||
      row.nameAr.includes(searchValue.trim()) ||
      row.procedureEn.toLowerCase().includes(q)
    );
  });

  const pageSize = 2;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <Breadcrumb
            items={[
              { label: t('app.name'), to: '/' },
              { label: t('ds.breadcrumbCurrent') }
            ]}
          />
        }
        title={t('ds.title')}
        subtitle={t('ds.subtitle')}
        actions={<LanguageSwitcher variant="surface" />}
      />

      {/* Persistent Medical Safety Banner Demo */}
      <MedicalSafetyBanner
        title={t('ds.safetyTitle')}
        allergies={t('ds.safetyAllergiesSample')}
        chronicConditions={t('ds.safetyConditionsSample')}
      />

      {/* Section Navigation Tabs */}
      <TabBar<ShowcaseTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'foundations', label: t('ds.tabFoundations'), icon: <Sparkles className="w-4 h-4" /> },
          { id: 'controls', label: t('ds.tabControls'), icon: <ClipboardList className="w-4 h-4" /> },
          { id: 'data', label: t('ds.tabData'), icon: <Layers className="w-4 h-4" />, count: filteredRows.length },
          { id: 'overlays', label: t('ds.tabOverlays'), icon: <ShieldAlert className="w-4 h-4" /> }
        ]}
      />

      {/* TAB 1: TOKENS, TYPOGRAPHY, FORMATTING, SPACING, BREAKPOINTS */}
      {activeTab === 'foundations' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={t('ds.colorsTitle')}
              subtitle={t('ds.colorsSubtitle')}
            />
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2.5">
                  {t('ds.colorsBrandGroup')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { name: 'Cypress 950', hex: COLORS.brand.cypress950, cls: 'bg-cypress-950 text-white' },
                    { name: 'Cypress 900 (Rail)', hex: COLORS.brand.cypress900, cls: 'bg-cypress-900 text-white' },
                    { name: 'Cypress 800', hex: COLORS.brand.cypress800, cls: 'bg-cypress-800 text-white' },
                    { name: 'Clinical 600 (Primary)', hex: COLORS.brand.teal600, cls: 'bg-clinical-600 text-white' },
                    { name: 'Clinical 700 (Hover)', hex: COLORS.brand.teal700, cls: 'bg-clinical-700 text-white' },
                    { name: 'Clinical 50 (Tint)', hex: COLORS.brand.teal50, cls: 'bg-clinical-50 text-clinical-700 border border-clinical-200' }
                  ].map((swatch) => (
                    <div key={swatch.name} className="rounded-[10px] border border-porcelain-200 overflow-hidden bg-white">
                      <div className={`h-14 px-3 py-2 flex items-end font-mono text-[11px] font-semibold ${swatch.cls}`}>
                        <span dir="ltr">{swatch.hex}</span>
                      </div>
                      <div className="px-2.5 py-2 text-xs font-semibold text-ink-900 truncate">
                        {swatch.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2.5">
                  {t('ds.colorsSurfaceGroup')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { name: 'Porcelain Canvas', hex: COLORS.surface.canvas, bg: COLORS.surface.canvas, fg: '#162624' },
                    { name: 'Enamel Surface', hex: COLORS.surface.card, bg: COLORS.surface.card, fg: '#162624' },
                    { name: 'Mineral Border', hex: COLORS.surface.borderSubtle, bg: COLORS.surface.borderSubtle, fg: '#162624' },
                    { name: 'Ink Primary', hex: COLORS.ink.primary, bg: COLORS.ink.primary, fg: '#FFFFFF' },
                    { name: 'Ink Secondary', hex: COLORS.ink.secondary, bg: COLORS.ink.secondary, fg: '#FFFFFF' },
                    { name: 'Ink Muted', hex: COLORS.ink.muted, bg: COLORS.ink.muted, fg: '#FFFFFF' }
                  ].map((swatch) => (
                    <div key={swatch.name} className="rounded-[10px] border border-porcelain-200 overflow-hidden bg-white">
                      <div
                        className="h-14 px-3 py-2 flex items-end font-mono text-[11px] font-semibold"
                        style={{ backgroundColor: swatch.bg, color: swatch.fg }}
                      >
                        <span dir="ltr">{swatch.hex}</span>
                      </div>
                      <div className="px-2.5 py-2 text-xs font-semibold text-ink-900 truncate">
                        {swatch.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2.5">
                  {t('ds.colorsOdontogramGroup')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(COLORS.odontogram).map(([key, hex]) => (
                    <div
                      key={key}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] border border-porcelain-200 bg-porcelain-50/70 text-xs"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                      <span className="font-semibold text-ink-900 capitalize">{key}</span>
                      <span dir="ltr" className="font-mono text-[11px] text-ink-500">
                        {hex}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Bilingual Typography & Culture-Aware Formatting */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader
                title={t('ds.typoTitle')}
                subtitle="Plus Jakarta Sans (EN) · IBM Plex Sans Arabic (AR) · JetBrains Mono"
              />
              <div className="divide-y divide-porcelain-200">
                <div className="py-3 space-y-1">
                  <div className="text-xl font-bold text-ink-950 tracking-tight">
                    {t('ds.typoSampleTitle')}
                  </div>
                  <span className="font-mono text-xs text-ink-500">Page Title · 24px / 32px · 700</span>
                </div>
                <div className="py-3 space-y-1">
                  <div className="text-base font-bold text-ink-950">
                    {t('ds.typoSampleSection')}
                  </div>
                  <span className="font-mono text-xs text-ink-500">Section Title · 16px / 24px · 700</span>
                </div>
                <div className="py-3 space-y-1">
                  <div className="text-sm text-ink-700 leading-relaxed">
                    {t('ds.typoSampleBody')}
                  </div>
                  <span className="font-mono text-xs text-ink-500">Body · 14px / 22px · 400</span>
                </div>
                <div className="py-3 flex flex-wrap items-center gap-2.5">
                  <span className="text-2xl font-bold text-ink-950 dcms-tabular">
                    {formatCurrency(148750, 'EGP')}
                  </span>
                  <CodePill code="PAT-0042" />
                  <CodePill code="INV-2026-019" />
                  <ToothBadge toothNumber={16} surfaces="MO" />
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title={t('ds.formattingTitle')}
                subtitle={`${t('ds.formattingSubtitle')} (${locale})`}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-xs font-semibold text-ink-500">{t('ds.formattingDateLabel')}</div>
                  <div data-testid="formatted-date" className="font-bold text-ink-950 mt-1 dcms-tabular">
                    {formatDate(SAMPLE_TIMESTAMP)}
                  </div>
                </div>
                <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-xs font-semibold text-ink-500">{t('ds.formattingTimeLabel')}</div>
                  <div data-testid="formatted-time" className="font-bold text-ink-950 mt-1 dcms-tabular">
                    {formatTime(SAMPLE_TIMESTAMP)}
                  </div>
                </div>
                <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-xs font-semibold text-ink-500">{t('ds.formattingNumberLabel')}</div>
                  <div data-testid="formatted-number" className="font-bold text-ink-950 mt-1 dcms-tabular">
                    {formatNumber(12450.75, { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-xs font-semibold text-ink-500">{t('ds.formattingCurrencyLabel')}</div>
                  <div data-testid="formatted-currency" className="font-bold text-clinical-700 mt-1 dcms-tabular">
                    {formatCurrency(84500.5, 'EGP')}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Spacing Scale & Layout Dimensions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader title={t('ds.spacingTitle')} subtitle={t('ds.spacingSubtitle')} />
              <div className="space-y-2.5">
                {Object.entries(SPACING).map(([token, px]) => (
                  <div key={token} className="flex items-center gap-3 text-xs">
                    <span dir="ltr" className="w-16 font-mono text-ink-500 shrink-0">
                      space-{token}
                    </span>
                    <span dir="ltr" className="w-10 font-mono font-semibold text-ink-900 dcms-tabular shrink-0">
                      {px}
                    </span>
                    <div className="h-3 rounded-sm bg-clinical-600/85" style={{ width: px }} />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title={t('ds.layoutTitle')} subtitle={t('ds.layoutSubtitle')} />
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Sidebar Width</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">
                      <span dir="ltr">{LAYOUT.sidebarWidthPx}px</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Top Bar Height</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">
                      <span dir="ltr">{LAYOUT.topBarHeightPx}px</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Content Max Width</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">
                      <span dir="ltr">{LAYOUT.contentMaxWidthPx}px</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Min Clinical Target</div>
                    <div className="font-mono font-bold text-clinical-700 mt-0.5">
                      <span dir="ltr">{LAYOUT.minClinicalTouchTargetPx}px</span>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-porcelain-200 flex flex-wrap gap-1.5">
                  {Object.entries(BREAKPOINTS).map(([name, val]) => (
                    <Badge key={name} variant="neutral" size="xs" className="font-mono">
                      <span dir="ltr">
                        {name}: {val}px
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: BUTTONS, FORMS, ALERTS */}
      {activeTab === 'controls' && (
        <div className="space-y-6">
          <Card>
            <CardHeader title={t('ds.buttonsTitle')} subtitle={t('ds.buttonsSubtitle')} />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />}>
                  {t('ds.btnBook')}
                </Button>
                <Button variant="secondary" leftIcon={<FilePlus2 className="w-4 h-4" />}>
                  {t('ds.btnRecord')}
                </Button>
                <Button variant="outline">{t('common.cancel')}</Button>
                <Button variant="ghost">{t('ds.btnTimeline')}</Button>
                <Button variant="success" leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                  {t('ds.btnComplete')}
                </Button>
                <Button variant="warning">{t('ds.btnCheckIn')}</Button>
                <Button variant="danger" leftIcon={<Trash2 className="w-4 h-4" />}>
                  {t('ds.btnVoid')}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-porcelain-200">
                <Button size="xs" variant="outline">Extra Small (xs)</Button>
                <Button size="sm" variant="outline">Small (sm)</Button>
                <Button size="md" variant="primary">Default (md · 36px)</Button>
                <Button size="lg" variant="primary">Large (lg · 44px)</Button>
                <Button
                  variant="primary"
                  loading={buttonLoading}
                  onClick={() => {
                    setButtonLoading(true);
                    window.setTimeout(() => setButtonLoading(false), 1200);
                  }}
                >
                  {t('ds.btnTestLoading')}
                </Button>
                <Button variant="primary" disabled>
                  {t('ds.btnDisabled')}
                </Button>
                <IconButton label={t('ds.btnRecord')} variant="outline">
                  <Plus className="w-4 h-4" />
                </IconButton>
                <IconButton label={t('ds.btnVoid')} variant="danger">
                  <Trash2 className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={t('ds.formsTitle')} subtitle={t('ds.formsSubtitle')} />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label={t('ds.fieldSearchLabel')}
                htmlFor="ds-search"
                hint={t('ds.fieldSearchHint')}
              >
                <SearchInput
                  id="ds-search"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  onClear={() => setSearchValue('')}
                  placeholder={t('ds.fieldSearchPlaceholder')}
                />
              </FormField>

              <FormField label={t('ds.fieldDoctorLabel')} htmlFor="ds-doctor" required>
                <Select id="ds-doctor" defaultValue="1">
                  <option value="1">Dr. Ahmed Hassan — Endodontics</option>
                  <option value="2">Dr. Sara Mahmoud — Orthodontics</option>
                </Select>
              </FormField>

              <FormField
                label={t('ds.fieldPhoneErrLabel')}
                htmlFor="ds-phone-err"
                required
                error={t('ds.fieldPhoneErrMsg')}
              >
                <Input id="ds-phone-err" defaultValue="01012" hasError placeholder="010xxxxxxxx" />
              </FormField>

              <FormField label={t('ds.fieldNotesLabel')} htmlFor="ds-notes">
                <Textarea id="ds-notes" rows={2} defaultValue={t('ds.fieldNotesSample')} />
              </FormField>

              <div className="md:col-span-2 pt-1">
                <Checkbox
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  label={t('ds.checkboxLabel')}
                  description={t('ds.checkboxDesc')}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={t('ds.alertsTitle')} subtitle={t('ds.alertsSubtitle')} />
            <div className="space-y-3">
              {showDismissibleAlert ? (
                <Alert
                  variant="info"
                  title={t('ds.alertInfoTitle')}
                  dismissible
                  onDismiss={() => setShowDismissibleAlert(false)}
                >
                  {t('ds.alertInfoBody')}
                </Alert>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setShowDismissibleAlert(true)}>
                  {t('ds.alertRestore')}
                </Button>
              )}
              <Alert variant="success" title={t('ds.alertSuccessTitle')}>
                {t('ds.alertSuccessBody')}
              </Alert>
              <Alert variant="warning" title={t('ds.alertWarningTitle')}>
                {t('ds.alertWarningBody')}
              </Alert>
              <Alert variant="danger" title={t('ds.alertDangerTitle')}>
                {t('ds.alertDangerBody')}
              </Alert>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: BADGES, KPI STAT CARDS, DATA TABLE & PAGINATION */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label={t('ds.kpiToday')}
              value={formatNumber(18)}
              helper={t('ds.kpiTodayHelper')}
              tone="clinical"
              icon={<Calendar className="w-5 h-5" />}
            />
            <StatCard
              label={t('ds.kpiPatients')}
              value={formatNumber(1248)}
              helper={t('ds.kpiPatientsHelper')}
              tone="info"
              icon={<Users className="w-5 h-5" />}
            />
            <StatCard
              label={t('ds.kpiCollected')}
              value={formatCurrency(84500, 'EGP')}
              helper={`${t('ds.kpiCollectedHelper')}: ${formatPercent(91.4)}`}
              tone="healthy"
              icon={<CreditCard className="w-5 h-5" />}
            />
            <StatCard
              label={t('ds.kpiOutstanding')}
              value={formatCurrency(7950, 'EGP')}
              helper={t('ds.kpiOutstandingHelper')}
              tone="warning"
              icon={<Stethoscope className="w-5 h-5" />}
            />
          </div>

          <Card>
            <CardHeader title={t('ds.badgesTitle')} subtitle={t('ds.badgesSubtitle')} />
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6].map((status) => (
                  <AppointmentStatusBadge key={status} status={status} />
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-porcelain-200">
                {[1, 2, 3, 4, 5].map((status) => (
                  <InvoiceStatusBadge key={status} status={status} />
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-porcelain-200">
                <CodePill code="PAT-0001" />
                <CodePill code="DOC-002" />
                <CodePill code="INV-2026-0012" />
                <ToothBadge toothNumber={16} surfaces="MO" variant="info" />
                <ToothBadge toothNumber={46} surfaces="MOD" variant="endo" />
                <ToothBadge toothNumber={38} variant="danger" />
                <Badge variant="danger" icon={<ShieldAlert className="w-3 h-3" />}>
                  {t('safety.medicalAlert')}
                </Badge>
              </div>
            </div>
          </Card>

          <DataTableContainer
            toolbar={
              <>
                <SearchInput
                  value={searchValue}
                  onChange={(e) => {
                    setSearchValue(e.target.value);
                    setPage(1);
                  }}
                  onClear={() => {
                    setSearchValue('');
                    setPage(1);
                  }}
                  placeholder={t('ds.tableFilterPlaceholder')}
                  className="w-full sm:w-72"
                />
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant={tableMode === 'populated' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('populated')}
                  >
                    {t('ds.tableModeData')}
                  </Button>
                  <Button
                    size="xs"
                    variant={tableMode === 'loading' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('loading')}
                  >
                    {t('ds.tableModeLoading')}
                  </Button>
                  <Button
                    size="xs"
                    variant={tableMode === 'empty' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('empty')}
                  >
                    {t('ds.tableModeEmpty')}
                  </Button>
                </div>
              </>
            }
            footer={
              <PaginationBar
                pageNumber={safePage}
                totalPages={totalPages}
                totalCount={tableMode === 'populated' ? filteredRows.length : 0}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            }
          >
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('ds.colCode')}</TableHeaderCell>
                  <TableHeaderCell>{t('ds.colPatient')}</TableHeaderCell>
                  <TableHeaderCell>{t('ds.colProcedure')}</TableHeaderCell>
                  <TableHeaderCell>{t('ds.colAppointment')}</TableHeaderCell>
                  <TableHeaderCell>{t('ds.colInvoice')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('ds.colFee')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {tableMode === 'loading' ? (
                  <TableLoadingRow colSpan={6} rows={3} />
                ) : tableMode === 'empty' || visibleRows.length === 0 ? (
                  <TableEmptyRow
                    colSpan={6}
                    message={t('ds.tableEmptyMsg')}
                    action={
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setSearchValue('');
                          setTableMode('populated');
                        }}
                      >
                        {t('ds.tableResetFilter')}
                      </Button>
                    }
                  />
                ) : (
                  visibleRows.map((row) => (
                    <TableRow key={row.code}>
                      <TableCell>
                        <CodePill code={row.code} />
                      </TableCell>
                      <TableCell className="font-semibold text-ink-950">
                        {isAr ? row.nameAr : row.nameEn}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <ToothBadge toothNumber={row.tooth} surfaces={row.surface} />
                          <span className="text-ink-700">
                            {isAr ? row.procedureAr : row.procedureEn}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <AppointmentStatusBadge status={row.appointmentStatus} />
                      </TableCell>
                      <TableCell>
                        <InvoiceStatusBadge status={row.invoiceStatus} />
                      </TableCell>
                      <TableCell align="end" numeric>
                        {formatCurrency(row.amount, 'EGP')}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </DataTableContainer>
        </div>
      )}

      {/* TAB 4: MODALS, TOP CONTEXT BAR, EMPTY & LOADING STATES */}
      {activeTab === 'overlays' && (
        <div className="space-y-6">
          <Card padding="none" className="overflow-hidden">
            <TopContextBar
              start={
                <div className="flex items-center gap-2.5 min-w-0">
                  <CodePill code="PAT-0001" />
                  <span className="font-bold text-sm text-ink-950 truncate">
                    {isAr ? 'نادية حسن' : 'Nadia Hassan'}
                  </span>
                  <Badge variant="danger" size="xs" dot>
                    {t('ds.contextAllergy')}
                  </Badge>
                </div>
              }
              end={
                <div className="flex items-center gap-2">
                  <Button size="xs" variant="outline" onClick={() => setModalOpen(true)}>
                    {t('ds.openStdModal')}
                  </Button>
                  <Button size="xs" variant="danger" onClick={() => setReasonModalOpen(true)}>
                    {t('ds.openReasonModal')}
                  </Button>
                </div>
              }
            />
            <div className="p-5 space-y-4">
              {lastReason && (
                <Alert variant="success" title={t('ds.reasonCapturedTitle')}>
                  {lastReason}
                </Alert>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <EmptyState
                  icon={<ClipboardList className="w-5 h-5" />}
                  title={t('ds.emptyTitle')}
                  description={t('ds.emptyDesc')}
                  action={
                    <Button size="sm" variant="primary" onClick={() => setModalOpen(true)}>
                      {t('ds.emptyAction')}
                    </Button>
                  }
                />
                <Card className="flex items-center justify-center">
                  <LoadingState label={t('ds.loadingChart')} />
                </Card>
              </div>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('ds.stdModalTitle')}
        description={t('ds.stdModalDesc')}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              {t('common.close')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setModalOpen(false)}>
              {t('ds.stdModalSave')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={t('ds.stdModalTooth')} required>
            <Input defaultValue="16" />
          </FormField>
          <FormField label={t('ds.stdModalSurfaces')}>
            <Input defaultValue="MO" />
          </FormField>
        </div>
      </Modal>

      <ConfirmReasonModal
        open={reasonModalOpen}
        onClose={() => setReasonModalOpen(false)}
        onConfirm={(reason) => {
          setLastReason(reason);
          setReasonModalOpen(false);
        }}
        title={t('ds.reasonModalTitle')}
        description={t('ds.reasonModalDesc')}
        reasonLabel={t('ds.reasonModalLabel')}
        reasonPlaceholder={t('ds.reasonModalPlaceholder')}
        confirmLabel={t('ds.reasonModalConfirm')}
      />
    </div>
  );
}
