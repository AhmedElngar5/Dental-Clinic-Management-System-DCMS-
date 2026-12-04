import { useEffect, useState } from 'react';
import { History, Plus, Clock } from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  TOOTH_CONDITIONS,
  TREATMENT_ITEM_STATUS,
  type PatientDentalChart,
  type ToothHistory,
  type ToothState
} from '../types/api';

interface Props {
  patientId: number;
  canEdit: boolean;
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

export function FdiOdontogram({ patientId, canEdit }: Props) {
  const [chart, setChart] = useState<PatientDentalChart | null>(null);
  const [dentitionView, setDentitionView] = useState<'permanent' | 'deciduous' | 'mixed'>('permanent');
  const [asOfInput, setAsOfInput] = useState<string>('');
  const [committedAsOfUtc, setCommittedAsOfUtc] = useState<string>('');
  const [selectedTooth, setSelectedTooth] = useState<number>(36);
  const [toothHistory, setToothHistory] = useState<ToothHistory | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      return; // ignore partial keyboard input while user is still typing
    }
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1900 && parsed.getFullYear() <= 2100) {
      setCommittedAsOfUtc(parsed.toISOString());
    }
  };

  const loadChart = () => {
    const query = committedAsOfUtc ? `?asOfUtc=${encodeURIComponent(committedAsOfUtc)}` : '';
    apiFetch<PatientDentalChart>(`/api/patients/${patientId}/dental-chart${query}`)
      .then(setChart)
      .catch((e) => setError(e.message));
  };

  const loadToothHistory = (toothNum: number) => {
    apiFetch<ToothHistory>(`/api/patients/${patientId}/dental-chart/teeth/${toothNum}/history`)
      .then(setToothHistory)
      .catch(() => {});
  };

  useEffect(() => {
    loadChart();
  }, [patientId, committedAsOfUtc]);

  useEffect(() => {
    loadToothHistory(selectedTooth);
  }, [patientId, selectedTooth]);

  const toothMap = new Map<number, ToothState>();
  chart?.teeth.forEach((t) => toothMap.set(t.tooth.toothNumber, t));

  const selectedState = toothMap.get(selectedTooth);

  const handleSaveCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
      loadChart();
      loadToothHistory(selectedTooth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed recording tooth condition.');
    } finally {
      setSaving(false);
    }
  };

  const renderToothRow = (numbers: number[]) => (
    <div className="flex gap-1.5 justify-center">
      {numbers.map((num) => {
        const state = toothMap.get(num);
        const primaryCond = state?.activeConditions[0];
        const hasPlanned = state?.treatmentItems.some((t) => t.status === 1 || t.status === 2);
        const isSelected = selectedTooth === num;

        const fillForSurface = (check: (c: NonNullable<typeof primaryCond>) => boolean) => {
          const match = state?.activeConditions.find((c) => !c.surfaceCode || check(c));
          return match ? TOOTH_CONDITIONS[match.conditionType]?.fill ?? '#f8fafc' : '#f8fafc';
        };

        return (
          <button
            key={num}
            type="button"
            onClick={() => setSelectedTooth(num)}
            className={`flex flex-col items-center p-1 rounded-lg border transition-all cursor-pointer ${
              isSelected
                ? 'border-teal-600 ring-2 ring-teal-500/30 bg-teal-50/60'
                : hasPlanned
                ? 'border-amber-400 bg-amber-50/40 hover:border-teal-400'
                : 'border-slate-200 bg-white hover:border-slate-400'
            }`}
            title={state?.tooth.name ?? `FDI #${num}`}
          >
            <span className="text-[10px] font-bold text-slate-700 mb-0.5">{num}</span>
            <svg viewBox="0 0 40 40" className="w-8 h-8">
              {/* Top (Buccal/Facial) */}
              <polygon
                points="4,4 36,4 28,12 12,12"
                fill={fillForSurface((c) => c.surfaceBuccalFacial)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Bottom (Lingual/Palatal) */}
              <polygon
                points="12,28 28,28 36,36 4,36"
                fill={fillForSurface((c) => c.surfaceLingualPalatal)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Left (Mesial/Distal visual) */}
              <polygon
                points="4,4 12,12 12,28 4,36"
                fill={fillForSurface((c) => c.surfaceMesial)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Right */}
              <polygon
                points="36,4 36,36 28,28 28,12"
                fill={fillForSurface((c) => c.surfaceDistal)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Center (Occlusal / Incisal) */}
              <rect
                x="12"
                y="12"
                width="16"
                height="16"
                fill={fillForSurface((c) => c.surfaceOcclusalIncisal)}
                stroke="#475569"
                strokeWidth="1.2"
              />
              {primaryCond && primaryCond.conditionType === 9 && (
                <line x1="6" y1="6" x2="34" y2="34" stroke="#334155" strokeWidth="2.5" />
              )}
              {primaryCond && primaryCond.conditionType === 10 && (
                <>
                  <line x1="6" y1="6" x2="34" y2="34" stroke="#ef4444" strokeWidth="2.5" />
                  <line x1="34" y1="6" x2="6" y2="34" stroke="#ef4444" strokeWidth="2.5" />
                </>
              )}
            </svg>
            <div className="h-2 flex gap-0.5 mt-0.5">
              {state?.diagnoses.length ? <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="Has Diagnosis" /> : null}
              {hasPlanned ? <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Planned Treatment" /> : null}
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Dentition (FDI ISO 3950):</span>
          {(['permanent', 'deciduous', 'mixed'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setDentitionView(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                dentitionView === v ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" />
          <label className="text-xs font-medium text-slate-600" htmlFor="odontogram-asof">Snapshot As-Of:</label>
          <input
            id="odontogram-asof"
            type="datetime-local"
            value={asOfInput}
            onChange={(e) => handleAsOfChange(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2 py-1"
          />
          {(asOfInput || committedAsOfUtc) && (
            <button
              type="button"
              onClick={() => {
                setAsOfInput('');
                setCommittedAsOfUtc('');
              }}
              className="text-xs text-teal-700 font-semibold hover:underline cursor-pointer"
            >
              Reset to Current
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-2 bg-white p-3 rounded-xl border border-slate-200">
        {Object.entries(TOOTH_CONDITIONS).map(([id, meta]) => (
          <div key={id} className="flex items-center gap-1.5 text-xs text-slate-700 px-2 py-0.5 rounded bg-slate-50">
            <span className="w-3 h-3 rounded-sm border border-slate-400" style={{ backgroundColor: meta.fill }} />
            <span>{meta.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Dental Chart Canvas */}
        <div className="xl:col-span-2 bg-white p-5 rounded-xl border border-slate-200 space-y-5 overflow-x-auto">
          {(dentitionView === 'permanent' || dentitionView === 'mixed') && (
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
                Permanent Maxillary (Upper Arch: 18–11 | 21–28)
              </div>
              <div className="flex items-center justify-center gap-4 min-w-max">
                {renderToothRow(PERMANENT_QUADRANTS.q1)}
                <div className="w-0.5 h-12 bg-slate-300" />
                {renderToothRow(PERMANENT_QUADRANTS.q2)}
              </div>
            </div>
          )}

          {(dentitionView === 'deciduous' || dentitionView === 'mixed') && (
            <div className="space-y-3 py-2 bg-slate-50/70 rounded-xl">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
                Deciduous Arch (Primary: 55–51 | 61–65 / 85–81 | 71–75)
              </div>
              <div className="flex items-center justify-center gap-4 min-w-max">
                {renderToothRow(DECIDUOUS_QUADRANTS.q5)}
                <div className="w-0.5 h-12 bg-slate-300" />
                {renderToothRow(DECIDUOUS_QUADRANTS.q6)}
              </div>
              <div className="flex items-center justify-center gap-4 min-w-max">
                {renderToothRow(DECIDUOUS_QUADRANTS.q8)}
                <div className="w-0.5 h-12 bg-slate-300" />
                {renderToothRow(DECIDUOUS_QUADRANTS.q7)}
              </div>
            </div>
          )}

          {(dentitionView === 'permanent' || dentitionView === 'mixed') && (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-4 min-w-max">
                {renderToothRow(PERMANENT_QUADRANTS.q4)}
                <div className="w-0.5 h-12 bg-slate-300" />
                {renderToothRow(PERMANENT_QUADRANTS.q3)}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
                Permanent Mandibular (Lower Arch: 48–41 | 31–38)
              </div>
            </div>
          )}
        </div>

        {/* Selected Tooth Inspector & Charting Form */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-lg bg-teal-100 text-teal-800 text-xs font-bold">
                FDI #{selectedTooth}
              </span>
              <span className="text-xs text-slate-500">
                {selectedState?.tooth.isPosterior ? 'Posterior (Occlusal O)' : 'Anterior (Incisal I)'}
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-2">
              {selectedState?.tooth.name ?? `Tooth ${selectedTooth}`}
            </h3>
          </div>

          {canEdit && !committedAsOfUtc && (
            <form onSubmit={handleSaveCondition} className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-teal-600" />
                Record Condition on #{selectedTooth}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Condition</label>
                  <select
                    value={conditionType}
                    onChange={(e) => setConditionType(Number(e.target.value))}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                  >
                    {Object.entries(TOOTH_CONDITIONS).map(([id, m]) => (
                      <option key={id} value={id}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(Number(e.target.value))}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                  >
                    <option value={1}>Mild</option>
                    <option value={2}>Moderate</option>
                    <option value={3}>Severe</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Surfaces (Optional for whole tooth)</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'm' as const, label: 'M (Mesial)' },
                    { key: 'oi' as const, label: selectedState?.tooth.isPosterior ? 'O (Occlusal)' : 'I (Incisal)' },
                    { key: 'd' as const, label: 'D (Distal)' },
                    { key: 'bf' as const, label: 'B/F (Buccal)' },
                    { key: 'lp' as const, label: 'L/P (Lingual)' }
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSurfaces((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                        surfaces[s.key]
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Clinical note (optional)..."
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Condition'}
              </button>
            </form>
          )}

          {/* Linked Diagnoses on Tooth */}
          {selectedState && selectedState.diagnoses.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700">Linked Diagnoses</div>
              {selectedState.diagnoses.map((dg) => (
                <div key={dg.diagnosisId} className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs">
                  <div className="font-semibold text-rose-900">{dg.description}</div>
                  <div className="text-[11px] text-rose-700">
                    {dg.surfaces ? `Surfaces: ${dg.surfaces} · ` : ''}
                    {dg.code ? `${dg.code} · ` : ''}
                    {new Date(dg.createdAtUtc).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Active & Planned Procedures on Tooth */}
          {selectedState && selectedState.treatmentItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700">Linked Procedures</div>
              {selectedState.treatmentItems.map((ti) => (
                <div key={ti.treatmentItemId} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs">
                  <div className="font-semibold text-slate-800">{ti.procedureName}</div>
                  <div className="text-[11px] text-slate-600">
                    {ti.surfaces ? `Surfaces: ${ti.surfaces} · ` : ''}
                    {TREATMENT_ITEM_STATUS[ti.status]} · {ti.netPrice} EGP
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Longitudinal Tooth History */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-500" />
              Tooth Change Timeline
            </div>
            {!toothHistory || toothHistory.conditionTimeline.length === 0 ? (
              <p className="text-xs text-slate-400">No conditions charted on tooth #{selectedTooth} yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {toothHistory.conditionTimeline.map((c) => {
                  const meta = TOOTH_CONDITIONS[c.conditionType];
                  return (
                    <div
                      key={c.id}
                      className={`p-2 rounded-lg border text-xs ${
                        c.isCurrent ? 'border-teal-300 bg-teal-50/40' : 'border-slate-200 bg-slate-50 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`px-2 py-0.5 rounded font-semibold text-[10px] ${meta?.badge}`}>
                          {meta?.label} {c.surfaceCode ? `(${c.surfaceCode})` : ''}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {c.isCurrent ? 'Current' : 'Superseded'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        {c.recordedByDoctorName} · {new Date(c.recordedAtUtc).toLocaleDateString()}
                      </div>
                      {c.notes && <div className="text-[11px] text-slate-700 mt-0.5">{c.notes}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
