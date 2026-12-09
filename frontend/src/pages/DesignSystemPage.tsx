import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FilePlus2,
  Languages,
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

export function DesignSystemPage() {
  const [lang, setLang] = useState<'en' | 'ar'>('en');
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

  // Toggle document direction while inspecting AR/EN and always restore LTR on unmount
  useEffect(() => {
    const html = document.documentElement;
    html.dir = isAr ? 'rtl' : 'ltr';
    html.lang = isAr ? 'ar' : 'en';
    return () => {
      html.dir = 'ltr';
      html.lang = 'en';
    };
  }, [isAr]);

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
              { label: isAr ? 'عيادة ميدي كير' : 'MediCare DCMS', to: '/' },
              { label: isAr ? 'نظام التصميم السريري' : 'Clinical Design System' }
            ]}
          />
        }
        title={isAr ? 'نظام تصميم ميدي كير — السيراميك والسرو العميق' : 'MediCare Design System — Ceramic & Deep Cypress'}
        subtitle={
          isAr
            ? 'الرموز اللونية والخطوط الثنائية اللغة والمكونات السريرية القابلة لإعادة الاستخدام لبرنامج إدارة عيادة الأسنان.'
            : 'Reusable clinical tokens, bilingual EN/AR typography, and accessible UI primitives engineered for dental clinic software.'
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Languages className="w-4 h-4" />}
            onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
          >
            {isAr ? 'Switch to English (LTR)' : 'التبديل للعربية (RTL)'}
          </Button>
        }
      />

      {/* Persistent Medical Safety Banner Demo */}
      <MedicalSafetyBanner
        title={isAr ? 'تنبيه السلامة الطبية — يُعرض دائماً أعلى ملف المريض' : 'Medical Safety Alert — Pinned Clinical Strip'}
        allergiesLabel={isAr ? 'الحساسية' : 'Allergies'}
        conditionsLabel={isAr ? 'الأمراض المزمنة' : 'Chronic Conditions'}
        allergies={isAr ? 'البنسلين، حساسية اللاتكس' : 'Penicillin, Latex Gloves'}
        chronicConditions={isAr ? 'السكري من النوع الثاني (مضبوط)، أسبرين يومي' : 'Type 2 Diabetes (Controlled), Daily Aspirin'}
      />

      {/* Section Navigation Tabs */}
      <TabBar<ShowcaseTab>
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel={isAr ? 'أقسام نظام التصميم' : 'Design system sections'}
        tabs={[
          { id: 'foundations', label: isAr ? 'الألوان والخطوط والأبعاد' : 'Tokens & Typography', icon: <Sparkles className="w-4 h-4" /> },
          { id: 'controls', label: isAr ? 'الأزرار والنماذج والتنبيهات' : 'Buttons, Forms & Alerts', icon: <ClipboardList className="w-4 h-4" /> },
          { id: 'data', label: isAr ? 'الجداول والشارات والبطاقات' : 'Tables, Badges & KPIs', icon: <Layers className="w-4 h-4" />, count: filteredRows.length },
          { id: 'overlays', label: isAr ? 'النوافذ والتنقل' : 'Modals & Navigation', icon: <ShieldAlert className="w-4 h-4" /> }
        ]}
      />

      {/* ====================================================================
          TAB 1: TOKENS, TYPOGRAPHY, SPACING, BREAKPOINTS
         ==================================================================== */}
      {activeTab === 'foundations' && (
        <div className="space-y-6">
          {/* Color Tokens */}
          <Card>
            <CardHeader
              title={isAr ? 'الرموز اللونية — السيراميك والسرو العميق' : 'Color Tokens — Ceramic & Deep Cypress'}
              subtitle={isAr ? 'ألوان منخفضة الوهج مخصصة لشاشات غرف الكشف الساطعة' : 'Low-glare ceramic surfaces paired with deep cypress navigation and high-contrast clinical semantics'}
            />
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2.5">
                  {isAr ? 'الألوان الأساسية والهوية' : 'Brand & Navigation Rail'}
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
                  {isAr ? 'الأسطح الخزفية والحدود والنصوص' : 'Ceramic Surfaces & Mineral Inks'}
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
                  {isAr ? 'ألوان حالات الأسنان (نظام FDI)' : 'FDI Odontogram Dental Condition Tokens'}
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

          {/* Bilingual Typography Scale */}
          <Card>
            <CardHeader
              title={isAr ? 'نظام الخطوط الثنائي اللغة (عربي + إنجليزي)' : 'Bilingual Typography System (EN + AR + Tabular Mono)'}
              subtitle="Plus Jakarta Sans (EN) · IBM Plex Sans Arabic (AR) · JetBrains Mono (Codes & FDI)"
            />
            <div className="divide-y divide-porcelain-200">
              <div className="py-3 flex flex-wrap items-baseline justify-between gap-4">
                <div className="text-2xl font-bold text-ink-950 tracking-tight">
                  {isAr ? 'ملف المريض السريري — عيادة ميدي كير' : 'Patient Clinical Record — MediCare DCMS'}
                </div>
                <span className="font-mono text-xs text-ink-500">Page Title · 24px / 32px · 700</span>
              </div>
              <div className="py-3 flex flex-wrap items-baseline justify-between gap-4">
                <div className="text-base font-bold text-ink-950">
                  {isAr ? 'خطة العلاج والمخطط السني (FDI)' : 'Treatment Plan & FDI Odontogram'}
                </div>
                <span className="font-mono text-xs text-ink-500">Section Title · 16px / 24px · 700</span>
              </div>
              <div className="py-3 flex flex-wrap items-baseline justify-between gap-4">
                <div className="text-sm text-ink-700">
                  {isAr
                    ? 'تم فحص الضرس رقم 16 مع وجود تسوس متوسط بالسطح الطاحن والمتاخم وتم التوصية بحشو كومبوزيت.'
                    : 'Clinical examination of tooth #16 revealed moderate mesio-occlusal caries; composite restoration planned.'}
                </div>
                <span className="font-mono text-xs text-ink-500">Body · 14px / 22px · 400</span>
              </div>
              <div className="py-3 flex flex-wrap items-baseline justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[1.625rem] leading-8 font-bold text-ink-950 dcms-tabular">
                    EGP 148,750.00
                  </span>
                  <CodePill code="PAT-0042" />
                  <CodePill code="INV-2026-019" />
                  <ToothBadge toothNumber={16} surfaces="MO" />
                </div>
                <span className="font-mono text-xs text-ink-500">KPI Tabular (26px) + Mono Codes</span>
              </div>
            </div>
          </Card>

          {/* Spacing Scale & Layout Dimensions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader
                title={isAr ? 'مقياس المسافات (شبكة 4px)' : 'Spacing Scale (4px Base Grid)'}
                subtitle={isAr ? 'مسافات متناسقة للبطاقات والنماذج والجداول' : 'Consistent rhythm across dense clinical surfaces'}
              />
              <div className="space-y-2.5">
                {Object.entries(SPACING).map(([token, px]) => (
                  <div key={token} className="flex items-center gap-3 text-xs">
                    <span className="w-16 font-mono text-ink-500 shrink-0">space-{token}</span>
                    <span className="w-10 font-mono font-semibold text-ink-900 dcms-tabular shrink-0">
                      {px}
                    </span>
                    <div
                      className="h-3 rounded-sm bg-clinical-600/85"
                      style={{ width: px }}
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader
                title={isAr ? 'أبعاد التخطيط ونقاط الاستجابة' : 'Layout Dimensions & Breakpoints'}
                subtitle={isAr ? 'أهداف لمس سريرية ≥ 36px وتوافق من 360px حتى 1920px' : 'Clinical touch targets >= 36px; verified 360px to 1920px'}
              />
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Sidebar Width</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">{LAYOUT.sidebarWidthPx}px</div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Top Bar Height</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">{LAYOUT.topBarHeightPx}px</div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Content Max Width</div>
                    <div className="font-mono font-bold text-ink-900 mt-0.5">{LAYOUT.contentMaxWidthPx}px</div>
                  </div>
                  <div className="p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                    <div className="text-ink-500">Min Clinical Target</div>
                    <div className="font-mono font-bold text-clinical-700 mt-0.5">{LAYOUT.minClinicalTouchTargetPx}px</div>
                  </div>
                </div>
                <div className="pt-2 border-t border-porcelain-200 flex flex-wrap gap-1.5">
                  {Object.entries(BREAKPOINTS).map(([name, val]) => (
                    <Badge key={name} variant="neutral" size="xs" className="font-mono">
                      {name}: {val}px
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: BUTTONS, FORMS, ALERTS
         ==================================================================== */}
      {activeTab === 'controls' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={isAr ? 'الأزرار وحالات التفاعل' : 'Buttons & Interactive States'}
              subtitle={isAr ? 'جميع الأنماط والمقاسات مع حماية منع الإرسال المزدوج أثناء التحميل' : 'All semantic variants, sizes, icon buttons, and loading double-submit guard'}
            />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />}>
                  {isAr ? 'حجز موعد' : 'Book Appointment'}
                </Button>
                <Button variant="secondary" leftIcon={<FilePlus2 className="w-4 h-4" />}>
                  {isAr ? 'سجل طبي جديد' : 'New Medical Record'}
                </Button>
                <Button variant="outline">{isAr ? 'إلغاء' : 'Cancel'}</Button>
                <Button variant="ghost">{isAr ? 'عرض السجل' : 'View Timeline'}</Button>
                <Button variant="success" leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                  {isAr ? 'إتمام الزيارة' : 'Complete Visit'}
                </Button>
                <Button variant="warning">{isAr ? 'تسجيل وصول' : 'Check In'}</Button>
                <Button variant="danger" leftIcon={<Trash2 className="w-4 h-4" />}>
                  {isAr ? 'إلغاء الفاتورة' : 'Void Invoice'}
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
                  {isAr ? 'اختبار حالة التحميل' : 'Test Loading State'}
                </Button>
                <Button variant="primary" disabled>
                  {isAr ? 'معطل' : 'Disabled'}
                </Button>
                <IconButton label="Add clinical record" variant="outline">
                  <Plus className="w-4 h-4" />
                </IconButton>
                <IconButton label="Delete item" variant="danger">
                  <Trash2 className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={isAr ? 'مكونات النماذج السريرية' : 'Clinical Form Controls'}
              subtitle={isAr ? 'تسميات واضحة ورسائل خطأ دقيقة ودعم كامل للاتجاهين LTR و RTL' : 'Consistent focus rings, error states, hints, and logical RTL padding'}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label={isAr ? 'البحث عن مريض أو كود' : 'Patient Search'}
                htmlFor="ds-search"
                hint={isAr ? 'ابحث بالاسم أو الكود أو رقم الهاتف' : 'Search by name, code (PAT-0001), or phone'}
              >
                <SearchInput
                  id="ds-search"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  onClear={() => setSearchValue('')}
                  placeholder={isAr ? 'اكتب للبحث...' : 'Search PAT-0001 or patient name...'}
                />
              </FormField>

              <FormField
                label={isAr ? 'الطبيب المعالج' : 'Assigned Dentist'}
                htmlFor="ds-doctor"
                required
              >
                <Select id="ds-doctor" defaultValue="1">
                  <option value="1">Dr. Ahmed Hassan — Endodontics</option>
                  <option value="2">Dr. Sara Mahmoud — Orthodontics</option>
                </Select>
              </FormField>

              <FormField
                label={isAr ? 'الرقم القومي / الهاتف (مثال خطأ)' : 'Patient Phone (Validation Error Demo)'}
                htmlFor="ds-phone-err"
                required
                error={isAr ? 'رقم الهاتف غير صالح — يجب إدخال 11 رقماً.' : 'Invalid phone number — must contain 11 digits.'}
              >
                <Input
                  id="ds-phone-err"
                  defaultValue="01012"
                  hasError
                  placeholder="010xxxxxxxx"
                />
              </FormField>

              <FormField
                label={isAr ? 'ملاحظات الطبيب السريرية' : 'Clinical Examination Findings'}
                htmlFor="ds-notes"
              >
                <Textarea
                  id="ds-notes"
                  rows={2}
                  defaultValue={
                    isAr
                      ? 'لا يوجد ألم عند الطرق، اللثة المحيطة سليمة.'
                      : 'Negative percussion tenderness; surrounding gingiva healthy.'
                  }
                />
              </FormField>

              <div className="md:col-span-2 pt-1">
                <Checkbox
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  label={isAr ? 'تأكيد مراجعة الحساسية الدوائية قبل البدء' : 'Confirmed allergy & medication safety review'}
                  description={isAr ? 'مطلوب قبل صرف الأدوية أو التخدير الموضعي.' : 'Required prior to local anesthesia or prescribing.'}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={isAr ? 'التنبيهات ورسائل الحالة' : 'Alerts & Clinical Feedback'}
              subtitle={isAr ? 'ألوان مقترنة بالأيقونات لسهولة التمييز البصري' : 'Color always paired with icon and crisp semantic copy'}
            />
            <div className="space-y-3">
              {showDismissibleAlert ? (
                <Alert
                  variant="info"
                  title={isAr ? 'معلومة تشغيلية' : 'Schedule Reminder'}
                  dismissible
                  onDismiss={() => setShowDismissibleAlert(false)}
                >
                  {isAr
                    ? 'غرفة الكشف رقم 2 محجوزة لصيانة جهاز الأشعة الساعة 04:00 مساءً.'
                    : 'Operatory Chair 2 is reserved for X-ray sensor calibration at 16:00.'}
                </Alert>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setShowDismissibleAlert(true)}>
                  {isAr ? 'إعادة عرض التنبيه' : 'Restore Dismissible Info Alert'}
                </Button>
              )}
              <Alert variant="success" title={isAr ? 'تم الحفظ بنجاح' : 'Record Finalized'}>
                {isAr
                  ? 'تم اعتماد السجل الطبي وإضافته للجدول الزمني للمريض.'
                  : 'Medical record was finalized and locked for legal audit compliance.'}
              </Alert>
              <Alert variant="warning" title={isAr ? 'تحذير تعارض' : 'Concurrency Warning'}>
                {isAr
                  ? 'يوجد رصيد متبقي على الفاتورة قبل إغلاق خطة العلاج.'
                  : 'Invoice INV-2026-019 still has an outstanding balance of EGP 1,450.00.'}
              </Alert>
              <Alert variant="danger" title={isAr ? 'فشل الحجز' : 'Scheduling Conflict'}>
                {isAr
                  ? 'الطبيب المختار لديه موعد آخر متداخل في نفس التوقيت.'
                  : 'Selected doctor already has an overlapping appointment during this time slot.'}
              </Alert>
            </div>
          </Card>
        </div>
      )}

      {/* ====================================================================
          TAB 3: BADGES, KPI STAT CARDS, DATA TABLE & PAGINATION
         ==================================================================== */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label={isAr ? 'مواعيد اليوم' : "Today's Appointments"}
              value={18}
              helper={isAr ? '4 في الانتظار · 9 مكتمل' : '4 checked in · 9 completed'}
              tone="clinical"
              icon={<Calendar className="w-5 h-5" />}
            />
            <StatCard
              label={isAr ? 'إجمالي المرضى النشطين' : 'Active Patients'}
              value="1,248"
              helper={isAr ? '+24 مريض جديد هذا الشهر' : '+24 registered this month'}
              tone="info"
              icon={<Users className="w-5 h-5" />}
            />
            <StatCard
              label={isAr ? 'التحصيل الشهري (EGP)' : 'Monthly Collected'}
              value="84,500"
              helper={isAr ? 'بنسبة تحصيل 91.4%' : '91.4% collection rate'}
              tone="healthy"
              icon={<CreditCard className="w-5 h-5" />}
            />
            <StatCard
              label={isAr ? 'مستحقات مفتوحة (EGP)' : 'Outstanding Balance'}
              value="7,950"
              helper={isAr ? '6 فواتير بانتظار السداد' : '6 open invoices'}
              tone="warning"
              icon={<Stethoscope className="w-5 h-5" />}
            />
          </div>

          {/* Badges Showcase */}
          <Card>
            <CardHeader
              title={isAr ? 'الشارات ومعرّفات العيادة' : 'Badges & Dental Domain Identifiers'}
              subtitle={isAr ? 'لا تنقسم على سطرين أبداً على الموبايل (whitespace-nowrap)' : 'Color + dot + label with non-wrapping mobile protection'}
            />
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
                  {isAr ? 'تنبيه طبي' : 'Medical Alert'}
                </Badge>
              </div>
            </div>
          </Card>

          {/* Data Table + Pagination + Loading/Empty states */}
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
                  placeholder={isAr ? 'فلترة الجدول بالاسم أو الكود...' : 'Filter table by code or patient...'}
                  className="w-full sm:w-72"
                />
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant={tableMode === 'populated' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('populated')}
                  >
                    Data
                  </Button>
                  <Button
                    size="xs"
                    variant={tableMode === 'loading' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('loading')}
                  >
                    Loading
                  </Button>
                  <Button
                    size="xs"
                    variant={tableMode === 'empty' ? 'primary' : 'outline'}
                    onClick={() => setTableMode('empty')}
                  >
                    Empty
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
                previousLabel={isAr ? 'السابق' : 'Previous'}
                nextLabel={isAr ? 'التالي' : 'Next'}
              />
            }
          >
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{isAr ? 'كود المريض' : 'Patient Code'}</TableHeaderCell>
                  <TableHeaderCell>{isAr ? 'الاسم' : 'Patient'}</TableHeaderCell>
                  <TableHeaderCell>{isAr ? 'السن والإجراء' : 'Tooth & Procedure'}</TableHeaderCell>
                  <TableHeaderCell>{isAr ? 'حالة الموعد' : 'Appointment'}</TableHeaderCell>
                  <TableHeaderCell>{isAr ? 'الفاتورة' : 'Invoice'}</TableHeaderCell>
                  <TableHeaderCell align="end">{isAr ? 'التكلفة (EGP)' : 'Fee (EGP)'}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {tableMode === 'loading' ? (
                  <TableLoadingRow colSpan={6} rows={3} />
                ) : tableMode === 'empty' || visibleRows.length === 0 ? (
                  <TableEmptyRow
                    colSpan={6}
                    message={
                      isAr
                        ? 'لا توجد سجلات مطابقة لمعايير البحث الحالية.'
                        : 'No clinical records match the current filter.'
                    }
                    action={
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setSearchValue('');
                          setTableMode('populated');
                        }}
                      >
                        {isAr ? 'إعادة تعيين الفلتر' : 'Reset Filter'}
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
                        {row.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </DataTableContainer>
        </div>
      )}

      {/* ====================================================================
          TAB 4: MODALS, TOP CONTEXT BAR, EMPTY & LOADING STATES
         ==================================================================== */}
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
                    {isAr ? 'حساسية بنسلين' : 'Penicillin Allergy'}
                  </Badge>
                </div>
              }
              end={
                <div className="flex items-center gap-2">
                  <Button size="xs" variant="outline" onClick={() => setModalOpen(true)}>
                    {isAr ? 'فتح نافذة قياسية' : 'Open Standard Modal'}
                  </Button>
                  <Button size="xs" variant="danger" onClick={() => setReasonModalOpen(true)}>
                    {isAr ? 'إلغاء بسبب موثّق' : 'Open Audited Reason Modal'}
                  </Button>
                </div>
              }
            />
            <div className="p-5 space-y-4">
              {lastReason && (
                <Alert variant="success" title={isAr ? 'تم تسجيل سبب الإجراء' : 'Audited Reason Captured'}>
                  {lastReason}
                </Alert>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <EmptyState
                  icon={<ClipboardList className="w-5 h-5" />}
                  title={isAr ? 'لا توجد خطط علاجية نشطة' : 'No Active Treatment Plans'}
                  description={
                    isAr
                      ? 'ابدأ بإنشاء خطة علاجية مرتبطة بالمخطط السني FDI لهذا المريض.'
                      : 'Create a structured treatment plan linked to specific FDI teeth and fee schedule items.'
                  }
                  action={
                    <Button size="sm" variant="primary" onClick={() => setModalOpen(true)}>
                      {isAr ? 'إنشاء خطة علاج' : 'Create Treatment Plan'}
                    </Button>
                  }
                />
                <Card className="flex items-center justify-center">
                  <LoadingState
                    label={isAr ? 'جاري تحميل المخطط السني FDI...' : 'Loading FDI dental chart...'}
                  />
                </Card>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Standard Modal Demo */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isAr ? 'إضافة إجراء علاجي جديد' : 'Add Clinical Procedure'}
        description={
          isAr
            ? 'اضغط مفتاح Escape أو خارج النافذة لإغلاقها بأمان.'
            : 'Accessible dialog with Escape key dismissal, scroll lock, and sticky header/footer.'
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              {isAr ? 'إغلاق' : 'Close'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setModalOpen(false)}>
              {isAr ? 'حفظ الإجراء' : 'Save Procedure'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={isAr ? 'رقم السن (FDI)' : 'FDI Tooth Number'} required>
            <Input defaultValue="16" />
          </FormField>
          <FormField label={isAr ? 'السطوح المصابة' : 'Tooth Surfaces'}>
            <Input defaultValue="MO" />
          </FormField>
        </div>
      </Modal>

      {/* Audited Reason Modal Demo */}
      <ConfirmReasonModal
        open={reasonModalOpen}
        onClose={() => setReasonModalOpen(false)}
        onConfirm={(reason) => {
          setLastReason(reason);
          setReasonModalOpen(false);
        }}
        title={isAr ? 'إلغاء فاتورة — سبب إلزامي' : 'Void Invoice — Mandatory Reason'}
        description={
          isAr
            ? 'سيتم تسجيل هذا السبب في سجل المراجعة ولا يمكن التراجع عنه.'
            : 'This reason is permanently recorded in the clinic audit trail.'
        }
        reasonLabel={isAr ? 'سبب الإلغاء' : 'Void Reason'}
        reasonPlaceholder={isAr ? 'مثال: فاتورة مكررة عن طريق الخطأ...' : 'e.g. Duplicate draft invoice created in error...'}
        confirmLabel={isAr ? 'تأكيد الإلغاء' : 'Confirm Void'}
        cancelLabel={isAr ? 'تراجع' : 'Cancel'}
      />
    </div>
  );
}
