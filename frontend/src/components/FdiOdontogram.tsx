import { useCallback, useEffect, useState } from 'react';
import { Clock, History, Plus, RotateCcw } from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  COLORS,
  FormField,
  Input,
  LoadingState,
  Select,
  ToothBadge
} from './ui';
import { useLanguage, type TranslationKey } from '../i18n';
import type { PatientDentalChart, ToothCondition, ToothHistory, ToothState } from '../types/api';

interface Props {
  patientId: number;
  canEdit: boolean;
  currency?: string;
}

const PERMANENT_QUADRANTS = {
  q1: [18, 17, 16, 15, 14, 13, 12, 11],
  q2: [21, 22, 23, 24, 25, 26, 27, 28],
  q4: [48, 47, 46, 45, 44, 43, 42, 41],
  q3: [31, 32, 33, 34, 35, 36, 37, 38]
};

const DECIDUOUS_QUADRANTS = {
  q5: [55, 54, 53, 52, 51],
  q6: [61, 62, 63, 64, 65],
  q8: [85, 84, 83, 82, 81],
  q7: [71, 72, 73, 74, 75]
};

const CONDITION_META: Record<
  number,
  { key: TranslationKey; fill: string; badgeVariant: 'success' | 'danger' | 'info' | 'warning' | 'primary' | 'endo' | 'neutral' }
> = {
  1: { key: 'status.toothCondition.1', fill: COLORS.odontogram.healthy, badgeVariant: 'success' },
  2: { key: 'status.toothCondition.2', fill: COLORS.odontogram.caries, badgeVariant: 'danger' },
  3: { key: 'status.toothCondition.3', fill: COLORS.odontogram.filled, badgeVariant: 'info' },
  4: { key: 'status.toothCondition.4', fill: COLORS.odontogram.crown, badgeVariant: 'warning' },
  5: { key: 'status.toothCondition.5', fill: COLORS.odontogram.bridge, badgeVariant: 'warning' },
  6: { key: 'status.toothCondition.6', fill: COLORS.odontogram.implant, badgeVariant: 'primary' },
  7: { key: 'status.toothCondition.7', fill: COLORS.odontogram.rootCanal, badgeVariant: 'endo' },
  8: { key: 'status.toothCondition.8', fill: COLORS.odontogram.fractured, badgeVariant: 'warning' },
  9: { key: 'status.toothCondition.9', fill: COLORS.odontogram.missing, badgeVariant: 'neutral' },
  10: { key: 'status.toothCondition.10', fill: COLORS.odontogram.extracted, badgeVariant: 'danger' },
  11: { key: 'status.toothCondition.11', fill: COLORS.odontogram.impacted, badgeVariant: 'endo' },
  12: { key: 'status.toothCondition.12', fill: COLORS.odontogram.sealant, badgeVariant: 'info' },
  13: { key: 'status.toothCondition.13', fill: COLORS.odontogram.abscess, badgeVariant: 'danger' }
};

const TREATMENT_ITEM_KEYS: Record<number, TranslationKey> = {
  1: 'status.treatmentItem.1',
  2: 'status.treatmentItem.2',
  3: 'status.treatmentItem.3',
  4: 'status.treatmentItem.4'
};

function getQuadrant(toothNumber: number): number {
  return Math.floor(toothNumber / 10);
}

function isUpperArch(toothNumber: number): boolean {
  const q = getQuadrant(toothNumber);
  return q === 1 || q === 2 || q === 5 || q === 6;
}

function isPatientRight(toothNumber: number): boolean {
  const q = getQuadrant(toothNumber);
  return q === 1 || q === 4 || q === 5 || q === 8;
}

function isMolarOrPremolar(toothNumber: number): boolean {
  const pos = toothNumber % 10;
  return pos >= 4;
}

export function FdiOdontogram({ patientId, canEdit, currency = 'EGP' }: Props) {
  const { t, formatCurrency, formatDate, formatDateTime } = useLanguage();

  const [chart, setChart] = useState<PatientDentalChart | null>(null);
  const [loading, setLoading] = useState(true);
  const [dentitionView, setDentitionView] = useState<'permanent' | 'deciduous' | 'mixed'>('permanent');
  const [asOfInput, setAsOfInput] = useState<string>('');
  const [committedAsOfUtc, setCommittedAsOfUtc] = useState<string>('');
  const [selectedTooth, setSelectedTooth] = useState<number>(36);
  const [toothHistory, setToothHistory] = useState<ToothHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Condition entry form
  const [conditionType, setConditionType] = useState<number>(2); // Caries
  const [surfaces, setSurfaces] = useState({
    m: false,
    d: false,
    oi: false,
    bf: false,
    lp: false
  });
  const [severity, setSeverity] = useState<number>(2);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAsOfChange = (raw: string) => {
    setAsOfInput(raw);
    if (!raw) {
      setCommittedAsOfUtc('');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) {
      return;
    }
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1900 && parsed.getFullYear() <= 2100) {
      setCommittedAsOfUtc(parsed.toISOString());
    }
  };

  const loadChart = useCallback(() => {
    setLoading(true);
    const query = committedAsOfUtc ? `?asOfUtc=${encodeURIComponent(committedAsOfUtc)}` : '';
    apiFetch<PatientDentalChart>(`/api/patients/${patientId}/dental-chart${query}`)
      .then(setChart)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [patientId, committedAsOfUtc]);

  const loadToothHistory = useCallback(
    (toothNum: number) => {
      apiFetch<ToothHistory>(`/api/patients/${patientId}/dental-chart/teeth/${toothNum}/history`)
        .then(setToothHistory)
        .catch(() => {});
    },
    [patientId]
  );

  useEffect(() => {
    loadChart();
  }, [loadChart]);

  useEffect(() => {
    loadToothHistory(selectedTooth);
  }, [selectedTooth, loadToothHistory]);

  const toothMap = new Map<number, ToothState>();
  chart?.teeth.forEach((item) => toothMap.set(item.tooth.toothNumber, item));

  const selectedState = toothMap.get(selectedTooth);

  const handleSaveCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      await apiFetch(`/api/patients/${patientId}/dental-chart/conditions`, {
        method: 'POST',
        body: JSON.stringify({
          toothNumber: selectedTooth,
          conditionType,
          surfaceMesial: surfaces.m,
          surfaceDistal: surfaces.d,
          surfaceOcclusalIncisal: surfaces.oi,
          surfaceBuccalFacial: surfaces.bf,
          surfaceLingualPalatal: surfaces.lp,
          severity,
          medicalRecordId: null,
          notes: notes || null
        })
      });
      setSurfaces({ m: false, d: false, oi: false, bf: false, lp: false });
      setNotes('');
      setSuccessMsg(t('odo.savedSuccess', { tooth: selectedTooth }));
      loadChart();
      loadToothHistory(selectedTooth);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('odo.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const renderToothRow = (numbers: number[]) => (
    <div className="flex gap-1 lg:gap-1.5 justify-center">
      {numbers.map((num) => {
        const state = toothMap.get(num);
        const conditions = state?.activeConditions ?? [];
        const upper = isUpperArch(num);
        const rightSide = isPatientRight(num);
        const multiRoot = isMolarOrPremolar(num);

        const hasCondition = (typeId: number) => conditions.some((c) => c.conditionType === typeId);
        const hasPlanned = state?.treatmentItems.some((ti) => ti.status === 1 || ti.status === 2);
        const isSelected = selectedTooth === num;

        const fillForSurface = (check: (c: ToothCondition) => boolean) => {
          const match = conditions.find((c) => !c.surfaceCode || check(c));
          return match ? CONDITION_META[match.conditionType]?.fill ?? '#F8FAFC' : '#F8FAFC';
        };

        // Anatomically accurate ISO 3950 surface orientation:
        // Patient Right (Q1/Q4/Q5/Q8): Left = Distal, Right = Mesial (facing midline)
        // Patient Left  (Q2/Q3/Q6/Q7): Left = Mesial (facing midline), Right = Distal
        // Upper Arch (Q1/Q2/Q5/Q6): Top = Buccal/Facial, Bottom = Lingual/Palatal
        // Lower Arch (Q4/Q3/Q8/Q7): Top = Lingual/Palatal, Bottom = Buccal/Facial
        const topFill = fillForSurface((c) => (upper ? c.surfaceBuccalFacial : c.surfaceLingualPalatal));
        const bottomFill = fillForSurface((c) => (upper ? c.surfaceLingualPalatal : c.surfaceBuccalFacial));
        const leftFill = fillForSurface((c) => (rightSide ? c.surfaceDistal : c.surfaceMesial));
        const rightFill = fillForSurface((c) => (rightSide ? c.surfaceMesial : c.surfaceDistal));
        const centerFill = fillForSurface((c) => c.surfaceOcclusalIncisal);

        const isMissing = hasCondition(9);
        const isExtracted = hasCondition(10);
        const hasRootCanal = hasCondition(7);
        const hasImplant = hasCondition(6);
        const hasAbscess = hasCondition(13);
        const hasCrown = hasCondition(4) || hasCondition(5);

        const rootSvg = (
          <svg viewBox="0 0 36 18" className="w-7 h-3.5 lg:w-8 lg:h-4 shrink-0" aria-hidden="true">
            {upper ? (
              multiRoot ? (
                <path
                  d="M7,17 L10,4 C11,1 15,1 16,6 L18,12 L20,6 C21,1 25,1 26,4 L29,17 Z"
                  fill={isMissing || isExtracted ? '#F1F5F9' : '#FAFCFB'}
                  stroke={hasImplant ? '#0F766E' : '#94A3B8'}
                  strokeWidth="1.2"
                  strokeDasharray={isMissing ? '2 2' : undefined}
                />
              ) : (
                <path
                  d="M11,17 L15,3 C17,1 19,1 21,3 L25,17 Z"
                  fill={isMissing || isExtracted ? '#F1F5F9' : '#FAFCFB'}
                  stroke={hasImplant ? '#0F766E' : '#94A3B8'}
                  strokeWidth="1.2"
                  strokeDasharray={isMissing ? '2 2' : undefined}
                />
              )
            ) : multiRoot ? (
              <path
                d="M7,1 L10,14 C11,17 15,17 16,12 L18,6 L20,12 C21,17 25,17 26,14 L29,1 Z"
                fill={isMissing || isExtracted ? '#F1F5F9' : '#FAFCFB'}
                stroke={hasImplant ? '#0F766E' : '#94A3B8'}
                strokeWidth="1.2"
                strokeDasharray={isMissing ? '2 2' : undefined}
              />
            ) : (
              <path
                d="M11,1 L15,15 C17,17 19,17 21,15 L25,1 Z"
                fill={isMissing || isExtracted ? '#F1F5F9' : '#FAFCFB'}
                stroke={hasImplant ? '#0F766E' : '#94A3B8'}
                strokeWidth="1.2"
                strokeDasharray={isMissing ? '2 2' : undefined}
              />
            )}
            {hasRootCanal && (
              <line x1="18" y1="3" x2="18" y2="15" stroke="#7C3AED" strokeWidth="2.2" strokeLinecap="round" />
            )}
            {hasImplant && (
              <g stroke="#0F766E" strokeWidth="1.4">
                <line x1="18" y1="3" x2="18" y2="15" />
                <line x1="14" y1="6" x2="22" y2="6" />
                <line x1="14" y1="10" x2="22" y2="10" />
                <line x1="15" y1="14" x2="21" y2="14" />
              </g>
            )}
            {hasAbscess && (
              <circle cx="18" cy={upper ? 3.5 : 14.5} r="2.8" fill="#BE123C" />
            )}
          </svg>
        );

        const occlusalSvg = (
          <svg viewBox="0 0 40 40" className="w-7 h-7 lg:w-8 lg:h-8 shrink-0" aria-hidden="true">
            <polygon points="4,4 36,4 28,12 12,12" fill={topFill} stroke="#475569" strokeWidth="1.2" />
            <polygon points="12,28 28,28 36,36 4,36" fill={bottomFill} stroke="#475569" strokeWidth="1.2" />
            <polygon points="4,4 12,12 12,28 4,36" fill={leftFill} stroke="#475569" strokeWidth="1.2" />
            <polygon points="36,4 36,36 28,28 28,12" fill={rightFill} stroke="#475569" strokeWidth="1.2" />
            <rect x="12" y="12" width="16" height="16" fill={centerFill} stroke="#475569" strokeWidth="1.2" />
            {hasCrown && (
              <rect x="2.5" y="2.5" width="35" height="35" rx="4" fill="none" stroke="#D97706" strokeWidth="2.2" />
            )}
            {isMissing && (
              <line x1="6" y1="6" x2="34" y2="34" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
            )}
            {isExtracted && (
              <>
                <line x1="6" y1="6" x2="34" y2="34" stroke="#E11D48" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="34" y1="6" x2="6" y2="34" stroke="#E11D48" strokeWidth="2.5" strokeLinecap="round" />
              </>
            )}
          </svg>
        );

        return (
          <button
            key={num}
            type="button"
            onClick={() => setSelectedTooth(num)}
            aria-pressed={isSelected}
            title={state?.tooth.name ?? `FDI #${num}`}
            className={`flex flex-col items-center px-0.5 lg:px-1 py-1 lg:py-1.5 rounded-[9px] lg:rounded-[10px] border transition-all cursor-pointer ${
              isSelected
                ? 'border-clinical-600 ring-2 ring-clinical-600/25 bg-clinical-50/70 shadow-xs'
                : hasPlanned
                ? 'border-amber-400 bg-caution-50/60 hover:border-clinical-500'
                : 'border-porcelain-200 bg-white hover:border-ink-400'
            }`}
          >
            {upper && (
              <>
                <span className="text-[10px] font-mono font-bold text-ink-700 dcms-tabular">{num}</span>
                {rootSvg}
                {occlusalSvg}
              </>
            )}
            {!upper && (
              <>
                {occlusalSvg}
                {rootSvg}
                <span className="text-[10px] font-mono font-bold text-ink-700 dcms-tabular">{num}</span>
              </>
            )}
            <div className="h-2 flex items-center gap-0.5 mt-0.5">
              {state?.diagnoses.length ? (
                <span className="w-1.5 h-1.5 rounded-full bg-alert-600" title={t('odo.markerDiagnosis')} />
              ) : null}
              {hasPlanned ? (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title={t('odo.markerPlanned')} />
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );

  // Selected tooth orientation for enlarged interactive surface picker
  const selUpper = isUpperArch(selectedTooth);
  const selRight = isPatientRight(selectedTooth);
  const toggleSurface = (k: keyof typeof surfaces) =>
    setSurfaces((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink-500 uppercase tracking-wide">
              {t('odo.dentitionLabel')}:
            </span>
            <div className="inline-flex rounded-[9px] bg-porcelain-100 p-0.5 border border-porcelain-200">
              {(
                [
                  { id: 'permanent' as const, label: t('odo.viewPermanent') },
                  { id: 'deciduous' as const, label: t('odo.viewDeciduous') },
                  { id: 'mixed' as const, label: t('odo.viewMixed') }
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDentitionView(opt.id)}
                  className={`px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                    dentitionView === opt.id
                      ? 'bg-clinical-600 text-white shadow-xs'
                      : 'text-ink-700 hover:text-ink-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Clock className="w-4 h-4 text-ink-400 shrink-0" />
            <label className="text-xs font-semibold text-ink-700" htmlFor="odontogram-asof">
              {t('odo.snapshotLabel')}:
            </label>
            <Input
              id="odontogram-asof"
              type="datetime-local"
              value={asOfInput}
              onChange={(e) => handleAsOfChange(e.target.value)}
              className="w-auto min-h-8 py-1 text-xs"
            />
            {(asOfInput || committedAsOfUtc) && (
              <Button
                size="xs"
                variant="outline"
                leftIcon={<RotateCcw className="w-3 h-3" />}
                onClick={() => {
                  setAsOfInput('');
                  setCommittedAsOfUtc('');
                }}
              >
                {t('odo.resetCurrent')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {committedAsOfUtc && (
        <Alert variant="warning">
          {t('odo.historicalBanner', { date: formatDateTime(committedAsOfUtc) })}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert variant="success" dismissible onDismiss={() => setSuccessMsg(null)}>
          {successMsg}
        </Alert>
      )}

      {/* Clinical Condition Legend */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-500 me-1">
            {t('odo.legendTitle')}:
          </span>
          {Object.entries(CONDITION_META).map(([id, meta]) => (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 text-xs text-ink-700 px-2 py-0.5 rounded-[7px] bg-porcelain-50 border border-porcelain-200"
            >
              <span
                className="w-3 h-3 rounded-xs border border-black/20 shrink-0"
                style={{ backgroundColor: meta.fill }}
              />
              <span>{t(meta.key)}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-700 px-2 py-0.5 rounded-[7px] bg-alert-50 border border-alert-200">
            <span className="w-2 h-2 rounded-full bg-alert-600" />
            <span>{t('odo.markerDiagnosis')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-700 px-2 py-0.5 rounded-[7px] bg-caution-50 border border-caution-200">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>{t('odo.markerPlanned')}</span>
          </span>
        </div>
      </Card>

      {loading && !chart ? (
        <Card>
          <LoadingState label={t('odo.loading')} />
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Full-Width Dental Chart Arch Canvas — ALWAYS dir="ltr" per ISO 3950 clinical standard */}
          <Card className="overflow-x-auto">
            <div dir="ltr" className="min-w-max mx-auto space-y-5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-ink-400 px-2">
                <span>{t('odo.quadRight')} (Q1 / Q4)</span>
                <span>{t('odo.quadLeft')} (Q2 / Q3)</span>
              </div>

              {(dentitionView === 'permanent' || dentitionView === 'mixed') && (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-clinical-700 text-center">
                    {t('odo.archUpper')} · 18–11 | 21–28
                  </div>
                  <div className="flex items-center justify-center gap-2 lg:gap-3">
                    {renderToothRow(PERMANENT_QUADRANTS.q1)}
                    <div className="w-0.5 h-14 lg:h-16 bg-porcelain-300 rounded-full" />
                    {renderToothRow(PERMANENT_QUADRANTS.q2)}
                  </div>
                </div>
              )}

              {(dentitionView === 'deciduous' || dentitionView === 'mixed') && (
                <div className="space-y-3 py-3 px-4 bg-porcelain-50 border border-porcelain-200 rounded-[12px]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500 text-center">
                    {t('odo.archDeciduous')} · 55–51 | 61–65 · 85–81 | 71–75
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    {renderToothRow(DECIDUOUS_QUADRANTS.q5)}
                    <div className="w-0.5 h-14 bg-porcelain-300 rounded-full" />
                    {renderToothRow(DECIDUOUS_QUADRANTS.q6)}
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    {renderToothRow(DECIDUOUS_QUADRANTS.q8)}
                    <div className="w-0.5 h-14 bg-porcelain-300 rounded-full" />
                    {renderToothRow(DECIDUOUS_QUADRANTS.q7)}
                  </div>
                </div>
              )}

              {(dentitionView === 'permanent' || dentitionView === 'mixed') && (
                <div className="space-y-2.5">
                  <div className="h-px bg-porcelain-200 mx-4" />
                  <div className="flex items-center justify-center gap-2 lg:gap-3">
                    {renderToothRow(PERMANENT_QUADRANTS.q4)}
                    <div className="w-0.5 h-14 lg:h-16 bg-porcelain-300 rounded-full" />
                    {renderToothRow(PERMANENT_QUADRANTS.q3)}
                  </div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-clinical-700 text-center">
                    {t('odo.archLower')} · 48–41 | 31–38
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Selected Tooth Inspector & Interactive 5-Surface Charting Panel */}
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-porcelain-200">
              <div className="flex flex-wrap items-center gap-2.5">
                <ToothBadge toothNumber={selectedTooth} variant="primary" />
                <h3 className="text-base font-bold text-ink-950">
                  {selectedState?.tooth.name ?? `FDI #${selectedTooth}`}
                </h3>
              </div>
              <span className="text-xs font-medium text-ink-500">
                {selectedState?.tooth.isPosterior ? t('odo.posteriorLabel') : t('odo.anteriorLabel')}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {canEdit && !committedAsOfUtc && (
              <form
                onSubmit={handleSaveCondition}
                className="lg:col-span-6 space-y-3.5 p-4 rounded-[12px] bg-porcelain-50 border border-porcelain-200"
              >
                <div className="text-xs font-bold text-ink-900 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-clinical-600" />
                  <span>{t('odo.recordHeading', { tooth: selectedTooth })}</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label={t('odo.fieldCondition')} htmlFor="odo-cond">
                    <Select
                      id="odo-cond"
                      value={conditionType}
                      onChange={(e) => setConditionType(Number(e.target.value))}
                    >
                      {Object.entries(CONDITION_META).map(([id, meta]) => (
                        <option key={id} value={id}>
                          {t(meta.key)}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField label={t('odo.fieldSeverity')} htmlFor="odo-sev">
                    <Select
                      id="odo-sev"
                      value={severity}
                      onChange={(e) => setSeverity(Number(e.target.value))}
                    >
                      <option value={1}>{t('odo.severity.1')}</option>
                      <option value={2}>{t('odo.severity.2')}</option>
                      <option value={3}>{t('odo.severity.3')}</option>
                    </Select>
                  </FormField>
                </div>

                {/* Enlarged Interactive 5-Surface Tooth Click Target */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink-700">{t('odo.surfacesLabel')}</div>
                  <div className="flex items-center gap-4">
                    <div dir="ltr" className="shrink-0">
                      <svg
                        viewBox="0 0 80 80"
                        className="w-20 h-20 select-none"
                        aria-label={`FDI #${selectedTooth} interactive surface selector`}
                      >
                      {/* Top: Buccal on upper, Lingual on lower */}
                      <polygon
                        points="4,4 76,4 58,22 22,22"
                        fill={
                          (selUpper ? surfaces.bf : surfaces.lp)
                            ? CONDITION_META[conditionType]?.fill ?? '#0F766E'
                            : '#FFFFFF'
                        }
                        stroke="#334155"
                        strokeWidth="1.5"
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => toggleSurface(selUpper ? 'bf' : 'lp')}
                      />
                      <text x="40" y="16" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1E293B" pointerEvents="none">
                        {selUpper ? 'B' : 'L'}
                      </text>
                      {/* Bottom: Lingual on upper, Buccal on lower */}
                      <polygon
                        points="22,58 58,58 76,76 4,76"
                        fill={
                          (selUpper ? surfaces.lp : surfaces.bf)
                            ? CONDITION_META[conditionType]?.fill ?? '#0F766E'
                            : '#FFFFFF'
                        }
                        stroke="#334155"
                        strokeWidth="1.5"
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => toggleSurface(selUpper ? 'lp' : 'bf')}
                      />
                      <text x="40" y="70" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1E293B" pointerEvents="none">
                        {selUpper ? 'L' : 'B'}
                      </text>
                      {/* Left: Distal on patient right, Mesial on patient left */}
                      <polygon
                        points="4,4 22,22 22,58 4,76"
                        fill={
                          (selRight ? surfaces.d : surfaces.m)
                            ? CONDITION_META[conditionType]?.fill ?? '#0F766E'
                            : '#FFFFFF'
                        }
                        stroke="#334155"
                        strokeWidth="1.5"
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => toggleSurface(selRight ? 'd' : 'm')}
                      />
                      <text x="13" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1E293B" pointerEvents="none">
                        {selRight ? 'D' : 'M'}
                      </text>
                      {/* Right: Mesial on patient right, Distal on patient left */}
                      <polygon
                        points="76,4 76,76 58,58 58,22"
                        fill={
                          (selRight ? surfaces.m : surfaces.d)
                            ? CONDITION_META[conditionType]?.fill ?? '#0F766E'
                            : '#FFFFFF'
                        }
                        stroke="#334155"
                        strokeWidth="1.5"
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => toggleSurface(selRight ? 'm' : 'd')}
                      />
                      <text x="67" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1E293B" pointerEvents="none">
                        {selRight ? 'M' : 'D'}
                      </text>
                      {/* Center: Occlusal/Incisal */}
                      <rect
                        x="22"
                        y="22"
                        width="36"
                        height="36"
                        fill={
                          surfaces.oi
                            ? CONDITION_META[conditionType]?.fill ?? '#0F766E'
                            : '#FFFFFF'
                        }
                        stroke="#334155"
                        strokeWidth="1.5"
                        className="cursor-pointer hover:opacity-80"
                        onClick={() => toggleSurface('oi')}
                      />
                      <text x="40" y="43" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1E293B" pointerEvents="none">
                        {selectedState?.tooth.isPosterior ? 'O' : 'I'}
                      </text>
                      </svg>
                    </div>

                    <div className="flex flex-wrap gap-1.5 flex-1">
                      {(
                        [
                          { key: 'm' as const, label: t('odo.surfaceM') },
                          {
                            key: 'oi' as const,
                            label: selectedState?.tooth.isPosterior ? t('odo.surfaceO') : t('odo.surfaceI')
                          },
                          { key: 'd' as const, label: t('odo.surfaceD') },
                          { key: 'bf' as const, label: t('odo.surfaceBF') },
                          { key: 'lp' as const, label: t('odo.surfaceLP') }
                        ]
                      ).map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => toggleSurface(s.key)}
                          className={`px-2 py-1 rounded-[7px] text-[11px] font-semibold border transition-colors cursor-pointer ${
                            surfaces[s.key]
                              ? 'bg-clinical-600 text-white border-clinical-600'
                              : 'bg-white text-ink-700 border-porcelain-300 hover:border-clinical-500'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <Input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('odo.notePlaceholder')}
                />

                <Button type="submit" variant="primary" size="sm" fullWidth loading={saving}>
                  {t('odo.saveCondition')}
                </Button>
              </form>
            )}

            <div className={canEdit && !committedAsOfUtc ? 'lg:col-span-6 space-y-4' : 'lg:col-span-12 space-y-4'}>
            {/* Linked Diagnoses */}
            {selectedState && selectedState.diagnoses.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink-700">{t('odo.linkedDiagnoses')}</div>
                {selectedState.diagnoses.map((dg) => (
                  <div
                    key={dg.diagnosisId}
                    className="p-2.5 rounded-[10px] bg-alert-50 border border-alert-200 text-xs"
                  >
                    <div className="font-semibold text-alert-700">{dg.description}</div>
                    <div className="text-[11px] text-ink-500 mt-0.5 dcms-tabular">
                      {dg.surfaces ? `${t('odo.surfacesPrefix', { surfaces: dg.surfaces })} · ` : ''}
                      {dg.code ? `${dg.code} · ` : ''}
                      {formatDate(dg.createdAtUtc)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Linked Procedures */}
            {selectedState && selectedState.treatmentItems.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink-700">{t('odo.linkedProcedures')}</div>
                {selectedState.treatmentItems.map((ti) => {
                  const stKey = TREATMENT_ITEM_KEYS[ti.status];
                  return (
                    <div
                      key={ti.treatmentItemId}
                      className="p-2.5 rounded-[10px] bg-caution-50 border border-caution-200 text-xs"
                    >
                      <div className="font-semibold text-ink-900">{ti.procedureName}</div>
                      <div className="text-[11px] text-ink-700 mt-0.5 dcms-tabular">
                        {ti.surfaces ? `${t('odo.surfacesPrefix', { surfaces: ti.surfaces })} · ` : ''}
                        {stKey ? t(stKey) : `#${ti.status}`} · {formatCurrency(ti.netPrice, currency)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Longitudinal Tooth Timeline */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-ink-700 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-ink-500" />
                <span>{t('odo.timelineTitle')}</span>
              </div>
              {!toothHistory || toothHistory.conditionTimeline.length === 0 ? (
                <p className="text-xs text-ink-400">
                  {t('odo.timelineEmpty', { tooth: selectedTooth })}
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
                  {toothHistory.conditionTimeline.map((c) => {
                    const meta = CONDITION_META[c.conditionType];
                    return (
                      <div
                        key={c.id}
                        className={`p-2.5 rounded-[10px] border text-xs ${
                          c.isCurrent
                            ? 'border-clinical-200 bg-clinical-50/50'
                            : 'border-porcelain-200 bg-porcelain-50 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={meta?.badgeVariant ?? 'neutral'} size="xs">
                            {meta ? t(meta.key) : `#${c.conditionType}`}
                            {c.surfaceCode ? ` (${c.surfaceCode})` : ''}
                          </Badge>
                          <span className="text-[11px] font-medium text-ink-500">
                            {c.isCurrent ? t('odo.stateCurrent') : t('odo.stateSuperseded')}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-500 mt-1 dcms-tabular">
                          {c.recordedByDoctorName} · {formatDate(c.recordedAtUtc)}
                        </div>
                        {c.notes && <div className="text-xs text-ink-700 mt-1">{c.notes}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
