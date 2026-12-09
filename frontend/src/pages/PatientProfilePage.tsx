import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ClipboardList,
  Download,
  Edit2,
  Eye,
  FileText,
  Lock,
  Pill,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  Upload
} from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../api/client';
import { FdiOdontogram } from '../components/FdiOdontogram';
import { useAuth } from '../context/AuthContext';
import {
  APPOINTMENT_STATUS,
  ATTACHMENT_CATEGORIES,
  INVOICE_STATUS,
  TREATMENT_ITEM_STATUS,
  TREATMENT_PLAN_STATUS,
  type Invoice,
  type MedicalRecord,
  type PagedResult,
  type PatientAttachment,
  type PatientDetail,
  type PatientOverview,
  type Prescription,
  type Procedure,
  type TreatmentPlan
} from '../types/api';

type Tab = 'overview' | 'odontogram' | 'records' | 'plans' | 'prescriptions' | 'attachments' | 'invoices';

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const patientId = Number(id);
  const isValidPatientId = Number.isInteger(patientId) && patientId > 0;
  const { user, hasRole } = useAuth();

  const isDoctor = hasRole('Doctor');
  const isClinicalRead = hasRole('Doctor', 'Admin');
  const canEditPatient = hasRole('Admin', 'Receptionist', 'Doctor');
  const canManageAlerts = hasRole('Admin', 'Doctor');
  const isAccountantOnly = hasRole('Accountant') && !hasRole('Admin', 'Doctor', 'Receptionist');

  const [tab, setTab] = useState<Tab>(isAccountantOnly ? 'plans' : 'overview');
  const [overview, setOverview] = useState<PatientOverview | null>(null);
  const [patientDetail, setPatientDetail] = useState<PatientDetail | null>(null);
  const [loadingPatient, setLoadingPatient] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [plans, setPlans] = useState<TreatmentPlan[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [attachments, setAttachments] = useState<PatientAttachment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);
  const [printingRx, setPrintingRx] = useState<Prescription | null>(null);
  const [clinicHeader, setClinicHeader] = useState<{ clinicName: string; phone: string; address: string; currencyCode?: string } | null>(null);
  const [addendumRecordId, setAddendumRecordId] = useState<number | null>(null);
  const [addendumText, setAddendumText] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Edit Patient Modal
  const [editingPatient, setEditingPatient] = useState(false);
  const [patForm, setPatForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 1,
    phone: '',
    email: '',
    address: '',
    allergies: '',
    chronicConditions: '',
    medicalNotes: '',
    isActive: true
  });

  // Medical Record Form (Create or Edit Draft)
  const [editingRecordId, setEditingRecordId] = useState<number | null>(null);
  const [editingRecordRowVersion, setEditingRecordRowVersion] = useState<string | null>(null);
  const [mrForm, setMrForm] = useState({
    chiefComplaint: '',
    examinationFindings: '',
    clinicalNotes: '',
    finalizeNow: true,
    diagTooth: '',
    diagSurfaces: '',
    diagDesc: ''
  });

  // Multi-item Treatment Plan Form
  const [planTitle, setPlanTitle] = useState('');
  const [planItems, setPlanItems] = useState<{ procedureId: string; toothNumber: string; surfaces: string }[]>([
    { procedureId: '', toothNumber: '', surfaces: '' }
  ]);

  // Multi-medication Prescription Form
  const [rxNotes, setRxNotes] = useState('');
  const [rxItems, setRxItems] = useState([
    { medicationName: '', dosage: '', frequency: '', durationDays: 5, instructions: '' }
  ]);

  const [uploadCategory, setUploadCategory] = useState<number>(isClinicalRead ? 1 : 5);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = () => {
    setError(null);
    if (!isValidPatientId) {
      setLoadingPatient(false);
      setNotFoundError('Invalid patient identifier.');
      setOverview(null);
      setPatientDetail(null);
      return;
    }
    setNotFoundError(null);
    setLoadingPatient(true);
    const onPatientError = (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Patient could not be loaded.';
      setNotFoundError(msg);
      setOverview(null);
      setPatientDetail(null);
      setLoadingPatient(false);
    };
    if (!isAccountantOnly) {
      apiFetch<PatientOverview>(`/api/patients/${patientId}/overview`)
        .then((ov) => {
          setOverview(ov);
          setPatientDetail(ov.patient);
          setLoadingPatient(false);
        })
        .catch(onPatientError);
      apiFetch<PatientAttachment[]>(`/api/patients/${patientId}/attachments`).then(setAttachments).catch(() => {});
    } else {
      apiFetch<PatientDetail>(`/api/patients/${patientId}`)
        .then((p) => {
          setPatientDetail(p);
          setLoadingPatient(false);
        })
        .catch(onPatientError);
    }
    apiFetch<PagedResult<TreatmentPlan>>(`/api/treatment-plans?patientId=${patientId}&pageSize=50`)
      .then((r) => setPlans(r.items))
      .catch(() => {});
    apiFetch<Procedure[]>('/api/procedures?isActive=true').then(setProcedures).catch(() => {});
    apiFetch<PagedResult<Invoice>>(`/api/invoices?patientId=${patientId}&pageSize=50`)
      .then((r) => setInvoices(r.items))
      .catch(() => {});
    apiFetch<{ clinicName: string; phone: string; address: string; currencyCode?: string }>('/api/clinic/settings')
      .then(setClinicHeader)
      .catch(() => {});

    if (isClinicalRead) {
      apiFetch<MedicalRecord[]>(`/api/patients/${patientId}/medical-records`).then(setRecords).catch(() => {});
      apiFetch<Prescription[]>(`/api/patients/${patientId}/prescriptions`).then(setPrescriptions).catch(() => {});
    }
  };

  useEffect(() => {
    loadAll();
  }, [patientId]);

  const openEditPatient = () => {
    if (!overview) return;
    const p = overview.patient;
    setPatForm({
      firstName: p.firstName,
      lastName: p.lastName,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      phone: p.phone,
      email: p.email ?? '',
      address: p.address ?? '',
      allergies: p.allergies ?? '',
      chronicConditions: p.chronicConditions ?? '',
      medicalNotes: p.medicalNotes ?? '',
      isActive: p.isActive
    });
    setEditingPatient(true);
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/patients/${patientId}`, {
        method: 'PUT',
        body: JSON.stringify({
          firstName: patForm.firstName,
          lastName: patForm.lastName,
          dateOfBirth: patForm.dateOfBirth,
          gender: patForm.gender,
          phone: patForm.phone,
          alternatePhone: overview.patient.alternatePhone,
          email: patForm.email || null,
          nationalId: overview.patient.nationalId,
          address: patForm.address || null,
          emergencyContactName: overview.patient.emergencyContactName,
          emergencyContactPhone: overview.patient.emergencyContactPhone,
          allergies: patForm.allergies || null,
          chronicConditions: patForm.chronicConditions || null,
          medicalNotes: patForm.medicalNotes || null,
          isActive: patForm.isActive,
          rowVersion: overview.patient.rowVersion
        })
      });
      setEditingPatient(false);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating patient.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const diagnosesPayload = mrForm.diagDesc.trim()
      ? [{
          toothNumber: mrForm.diagTooth ? Number(mrForm.diagTooth) : null,
          surfaces: mrForm.diagSurfaces || null,
          code: null,
          description: mrForm.diagDesc,
          severity: 2
        }]
      : [];

    try {
      if (editingRecordId) {
        await apiFetch(`/api/medical-records/${editingRecordId}`, {
          method: 'PUT',
          body: JSON.stringify({
            chiefComplaint: mrForm.chiefComplaint,
            medicalHistoryUpdate: null,
            examinationFindings: mrForm.examinationFindings,
            clinicalNotes: mrForm.clinicalNotes || null,
            finalizeNow: mrForm.finalizeNow,
            diagnoses: diagnosesPayload,
            rowVersion: editingRecordRowVersion
          })
        });
      } else {
        await apiFetch('/api/medical-records', {
          method: 'POST',
          body: JSON.stringify({
            patientId,
            appointmentId: null,
            visitDateUtc: null,
            chiefComplaint: mrForm.chiefComplaint,
            medicalHistoryUpdate: null,
            examinationFindings: mrForm.examinationFindings,
            clinicalNotes: mrForm.clinicalNotes || null,
            finalizeNow: mrForm.finalizeNow,
            diagnoses: diagnosesPayload
          })
        });
      }
      setEditingRecordId(null);
      setEditingRecordRowVersion(null);
      setMrForm({ chiefComplaint: '', examinationFindings: '', clinicalNotes: '', finalizeNow: true, diagTooth: '', diagSurfaces: '', diagDesc: '' });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed saving medical record.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditDraft = (rec: MedicalRecord) => {
    const firstDiag = rec.diagnoses[0];
    setEditingRecordId(rec.id);
    setEditingRecordRowVersion(rec.rowVersion);
    setMrForm({
      chiefComplaint: rec.chiefComplaint,
      examinationFindings: rec.examinationFindings,
      clinicalNotes: rec.clinicalNotes ?? '',
      finalizeNow: false,
      diagTooth: firstDiag?.toothNumber ? String(firstDiag.toothNumber) : '',
      diagSurfaces: firstDiag?.surfaces ?? '',
      diagDesc: firstDiag?.description ?? ''
    });
  };

  const handleFinalizeDraft = async (recordId: number) => {
    try {
      await apiFetch(`/api/medical-records/${recordId}/finalize`, { method: 'POST' });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Finalize failed.');
    }
  };

  const handleSubmitAddendum = async (e: React.FormEvent, recordId: number) => {
    e.preventDefault();
    if (!addendumText.trim() || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/medical-records/${recordId}/addenda`, {
        method: 'POST',
        body: JSON.stringify({ addendumNote: addendumText })
      });
      setAddendumRecordId(null);
      setAddendumText('');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding addendum.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/treatment-plans', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          title: planTitle,
          clinicalNotes: null,
          initialStatus: 3, // Approved
          items: planItems.map((it, idx) => ({
            procedureId: Number(it.procedureId),
            assignedDoctorId: null,
            toothNumber: it.toothNumber ? Number(it.toothNumber) : null,
            surfaces: it.surfaces || null,
            customPrice: null,
            discountAmount: 0,
            priorityOrder: idx + 1,
            notes: null
          }))
        })
      });
      setPlanTitle('');
      setPlanItems([{ procedureId: '', toothNumber: '', surfaces: '' }]);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating treatment plan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateItemStatus = async (planId: number, itemId: number, status: number) => {
    try {
      await apiFetch(`/api/treatment-plans/${planId}/items/${itemId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes: null })
      });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating item status.');
    }
  };

  const handleCreateRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          medicalRecordId: null,
          appointmentId: null,
          notes: rxNotes || null,
          items: rxItems.map((m) => ({
            medicationName: m.medicationName,
            dosage: m.dosage,
            frequency: m.frequency,
            durationDays: Number(m.durationDays),
            quantity: null,
            instructions: m.instructions || null
          }))
        })
      });
      setRxNotes('');
      setRxItems([{ medicationName: '', dosage: '', frequency: '', durationDays: 5, instructions: '' }]);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed issuing prescription.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || submitting) return;
    setError(null);
    setSubmitting(true);
    const fd = new FormData();
    fd.append('category', String(uploadCategory));
    fd.append('file', uploadFile);
    try {
      await apiFetch(`/api/patients/${patientId}/attachments`, { method: 'POST', body: fd });
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (att: PatientAttachment) => {
    try {
      const blob = await apiDownloadBlob(`/api/patients/${patientId}/attachments/${att.id}/download`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.originalFileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download denied or failed.');
    }
  };

  const handlePreviewImage = async (att: PatientAttachment) => {
    try {
      const blob = await apiDownloadBlob(`/api/patients/${patientId}/attachments/${att.id}/download`);
      setPreviewImgUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
    }
  };

  const handleDeleteAttachment = async (attId: number) => {
    try {
      await apiFetch(`/api/patients/${patientId}/attachments/${attId}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const patient = overview?.patient ?? patientDetail;
  const currency = clinicHeader?.currencyCode || 'EGP';
  const meaningfulAllergies = patient?.allergies && !['none', 'n/a', 'nil', '-'].includes(patient.allergies.trim().toLowerCase()) ? patient.allergies : null;
  const meaningfulChronic = patient?.chronicConditions && !['none', 'n/a', 'nil', '-'].includes(patient.chronicConditions.trim().toLowerCase()) ? patient.chronicConditions : null;

  if (loadingPatient && !patient) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading patient profile...
      </div>
    );
  }

  if (notFoundError && !patient) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-4 max-w-lg mx-auto mt-8">
        <div className="text-rose-700 font-bold text-base">Patient Profile Unavailable</div>
        <p className="text-sm text-slate-600">{notFoundError}</p>
        <Link
          to="/patients"
          className="inline-flex px-4 py-2 rounded-lg bg-slate-900 hover:bg-teal-600 text-white text-xs font-semibold transition-colors"
        >
          ← Back to Patients Registry
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="no-print p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}

      {/* Pinned Patient Header & Medical Alert Banner */}
      {patient && (
        <div className="no-print bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-teal-100 text-teal-800 font-mono text-xs font-bold whitespace-nowrap shrink-0">
                  {patient.patientCode}
                </span>
                <h1 className="text-2xl font-bold text-slate-900">
                  {patient.firstName} {patient.lastName}
                </h1>
                {canEditPatient && (
                  <button
                    type="button"
                    onClick={openEditPatient}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" /> Edit
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-1">
                DOB: {patient.dateOfBirth} · Phone: {patient.phone} {patient.address ? `· ${patient.address}` : ''}
              </p>
            </div>

            {overview && (
              <div className="flex gap-3 text-xs">
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">Visits</div>
                  <div className="font-bold text-slate-800 text-sm">{overview.completedVisits} / {overview.totalAppointments}</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">Active Plans</div>
                  <div className="font-bold text-slate-800 text-sm">{overview.activeTreatmentPlans}</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-amber-700">Balance Due</div>
                  <div className="font-bold text-amber-900 text-sm">{overview.outstandingBalance.toLocaleString()} {currency}</div>
                </div>
              </div>
            )}
          </div>

          {(meaningfulAllergies || meaningfulChronic) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 flex items-start gap-3 text-rose-900 text-sm">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Medical Safety Alert: </span>
                {meaningfulAllergies && <span>Allergies: <strong>{meaningfulAllergies}</strong>. </span>}
                {meaningfulChronic && <span>Conditions: <strong>{meaningfulChronic}</strong>.</span>}
              </div>
            </div>
          )}

          {editingPatient && (
            <form onSubmit={handleSavePatient} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-800">Update Patient Profile</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required value={patForm.firstName} onChange={(e) => setPatForm({ ...patForm, firstName: e.target.value })} placeholder="First Name" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                <input required value={patForm.lastName} onChange={(e) => setPatForm({ ...patForm, lastName: e.target.value })} placeholder="Last Name" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                <input required value={patForm.phone} onChange={(e) => setPatForm({ ...patForm, phone: e.target.value })} placeholder="Phone" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                <input type="date" required value={patForm.dateOfBirth} onChange={(e) => setPatForm({ ...patForm, dateOfBirth: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                <select value={patForm.gender} onChange={(e) => setPatForm({ ...patForm, gender: Number(e.target.value) })} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white">
                  <option value={1}>Male</option>
                  <option value={2}>Female</option>
                </select>
                <input type="email" value={patForm.email} onChange={(e) => setPatForm({ ...patForm, email: e.target.value })} placeholder="Email" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                <input value={patForm.address} onChange={(e) => setPatForm({ ...patForm, address: e.target.value })} placeholder="Address" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                {canManageAlerts && (
                  <>
                    <input value={patForm.allergies} onChange={(e) => setPatForm({ ...patForm, allergies: e.target.value })} placeholder="Allergies" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                    <input value={patForm.chronicConditions} onChange={(e) => setPatForm({ ...patForm, chronicConditions: e.target.value })} placeholder="Chronic Conditions" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                    <input value={patForm.medicalNotes} onChange={(e) => setPatForm({ ...patForm, medicalNotes: e.target.value })} placeholder="Baseline Medical Notes" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
                  </>
                )}
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
                <button type="button" onClick={() => setEditingPatient(false)} className="px-4 py-1.5 rounded-lg bg-white border text-xs font-semibold cursor-pointer">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {[
          { id: 'overview' as const, label: 'Overview', show: !isAccountantOnly },
          { id: 'odontogram' as const, label: 'Dental Chart (FDI)', show: isClinicalRead },
          { id: 'records' as const, label: 'Medical Records', show: isClinicalRead },
          { id: 'plans' as const, label: 'Treatment Plans', show: true },
          { id: 'prescriptions' as const, label: 'Prescriptions', show: isClinicalRead },
          { id: 'attachments' as const, label: 'X-Rays & Attachments', show: !isAccountantOnly },
          { id: 'invoices' as const, label: 'Invoices & Balance', show: true }
        ]
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && overview && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-800 mb-3">Recent Appointments</h2>
          {overview.recentAppointments.length === 0 ? (
            <p className="text-sm text-slate-400">No appointments recorded for this patient yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {overview.recentAppointments.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-semibold text-slate-800">{a.visitType} — {a.doctorName}</div>
                    <div className="text-xs text-slate-500">{new Date(a.startAtUtc).toLocaleString()} ({a.durationMinutes} min)</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${APPOINTMENT_STATUS[a.status]?.color}`}>
                    {APPOINTMENT_STATUS[a.status]?.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Odontogram Tab */}
      {tab === 'odontogram' && isClinicalRead && (
        <FdiOdontogram patientId={patientId} canEdit={isDoctor} />
      )}

      {/* Medical Records Tab */}
      {tab === 'records' && isClinicalRead && (
        <div className="space-y-5">
          {isDoctor && (
            <form onSubmit={handleSaveRecord} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-600" />
                  {editingRecordId ? `Editing Draft Record #${editingRecordId}` : 'New Clinical Visit Record'}
                </h2>
                {editingRecordId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecordId(null);
                      setEditingRecordRowVersion(null);
                      setMrForm({ chiefComplaint: '', examinationFindings: '', clinicalNotes: '', finalizeNow: true, diagTooth: '', diagSurfaces: '', diagDesc: '' });
                    }}
                    className="text-xs text-slate-500 underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Chief Complaint (e.g., Spontaneous pain lower left)"
                  value={mrForm.chiefComplaint}
                  onChange={(e) => setMrForm({ ...mrForm, chiefComplaint: e.target.value })}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Clinical Examination Findings"
                  value={mrForm.examinationFindings}
                  onChange={(e) => setMrForm({ ...mrForm, examinationFindings: e.target.value })}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  placeholder="Optional Diagnosis Description"
                  value={mrForm.diagDesc}
                  onChange={(e) => setMrForm({ ...mrForm, diagDesc: e.target.value })}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    placeholder="FDI Tooth (e.g. 36)"
                    value={mrForm.diagTooth}
                    onChange={(e) => setMrForm({ ...mrForm, diagTooth: e.target.value })}
                    className="w-1/2 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Surfaces (MO)"
                    value={mrForm.diagSurfaces}
                    onChange={(e) => setMrForm({ ...mrForm, diagSurfaces: e.target.value })}
                    className="w-1/2 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Additional clinical notes..."
                value={mrForm.clinicalNotes}
                onChange={(e) => setMrForm({ ...mrForm, clinicalNotes: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={mrForm.finalizeNow}
                    onChange={(e) => setMrForm({ ...mrForm, finalizeNow: e.target.checked })}
                  />
                  Finalize & lock record immediately (immutable)
                </label>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
                  {submitting ? 'Saving...' : editingRecordId ? 'Update Draft' : 'Save Record'}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {records.length === 0 ? (
              <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
                No medical records documented for this patient yet.
              </div>
            ) : records.map((rec) => (
              <div key={rec.id} className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">
                    {rec.chiefComplaint} <span className="text-xs font-normal text-slate-500">by {rec.doctorName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${rec.status === 2 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {rec.status === 2 ? 'Finalized (Locked)' : 'Draft'}
                    </span>
                    {isDoctor && rec.status === 1 && user?.doctorId === rec.doctorId && (
                      <>
                        <button type="button" onClick={() => startEditDraft(rec)} className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer">
                          Edit Draft
                        </button>
                        <button type="button" onClick={() => handleFinalizeDraft(rec.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
                          <Lock className="w-3 h-3" /> Finalize
                        </button>
                      </>
                    )}
                    {isDoctor && rec.status === 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddendumRecordId(addendumRecordId === rec.id ? null : rec.id);
                          setAddendumText('');
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        + Addendum
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-sm text-slate-700"><strong>Findings:</strong> {rec.examinationFindings}</div>
                {rec.clinicalNotes && <div className="text-sm text-slate-600">{rec.clinicalNotes}</div>}
                {rec.diagnoses.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {rec.diagnoses.map((d) => (
                      <span key={d.id} className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        {d.toothNumber ? `#${d.toothNumber}${d.surfaces ? ` (${d.surfaces})` : ''}: ` : ''}{d.description}
                      </span>
                    ))}
                  </div>
                )}
                {addendumRecordId === rec.id && (
                  <form onSubmit={(e) => handleSubmitAddendum(e, rec.id)} className="mt-2 flex gap-2">
                    <input
                      required
                      value={addendumText}
                      onChange={(e) => setAddendumText(e.target.value)}
                      placeholder="Write immutable clinical addendum..."
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button type="submit" className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">Save</button>
                    <button type="button" onClick={() => setAddendumRecordId(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
                  </form>
                )}
                {rec.addenda.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                    {rec.addenda.map((a) => (
                      <div key={a.id} className="text-xs text-slate-600 bg-slate-50 p-2 rounded">
                        <strong>Addendum ({a.authorDoctorName}):</strong> {a.addendumNote}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Treatment Plans Tab */}
      {tab === 'plans' && (
        <div className="space-y-5">
          {isDoctor && (
            <form onSubmit={handleCreatePlan} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-teal-600" /> Create Treatment Plan
                </h2>
                <button
                  type="button"
                  onClick={() => setPlanItems([...planItems, { procedureId: '', toothNumber: '', surfaces: '' }])}
                  className="px-2.5 py-1 rounded bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  + Add Procedure Row
                </button>
              </div>
              <input
                required
                placeholder="Plan Title (e.g. Comprehensive Restorative Plan)"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <div className="space-y-2">
                {planItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <select
                      required
                      value={it.procedureId}
                      onChange={(e) => setPlanItems(planItems.map((row, i) => i === idx ? { ...row, procedureId: e.target.value } : row))}
                      className="sm:col-span-2 border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Select Procedure...</option>
                      {procedures.map((pr) => (
                        <option key={pr.id} value={pr.id}>{pr.code} — {pr.name} ({pr.defaultPrice} EGP)</option>
                      ))}
                    </select>
                    <input
                      placeholder="FDI Tooth (e.g. 36)"
                      value={it.toothNumber}
                      onChange={(e) => setPlanItems(planItems.map((row, i) => i === idx ? { ...row, toothNumber: e.target.value } : row))}
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <div className="flex gap-1.5">
                      <input
                        placeholder="Surfaces (MO)"
                        value={it.surfaces}
                        onChange={(e) => setPlanItems(planItems.map((row, i) => i === idx ? { ...row, surfaces: e.target.value } : row))}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      />
                      {planItems.length > 1 && (
                        <button type="button" onClick={() => setPlanItems(planItems.filter((_, i) => i !== idx))} className="px-2 text-rose-600 text-xs font-bold cursor-pointer">×</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
                <Plus className="w-4 h-4" /> {submitting ? 'Creating...' : 'Create Plan'}
              </button>
            </form>
          )}

          {plans.length === 0 ? (
            <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
              No treatment plans created for this patient yet.
            </div>
          ) : plans.map((tp) => (
            <div key={tp.id} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-700 mr-2">{tp.planNumber}</span>
                  <span className="font-bold text-slate-900">{tp.title}</span>
                  <span className="text-xs text-slate-500 ml-2">by {tp.doctorName}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold">{tp.completionPercentage}% Complete</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-semibold">{TREATMENT_PLAN_STATUS[tp.status]}</span>
                  <span className="font-bold text-slate-900">{tp.totalEstimatedAmount.toLocaleString()} {currency}</span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {tp.items.map((item) => (
                  <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold text-slate-800">{item.procedureNameSnapshot}</span>
                      {item.toothNumber && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          #{item.toothNumber} {item.surfaces ?? ''}
                        </span>
                      )}
                      {item.isInvoiced && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Invoiced</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-700">{item.netPrice.toLocaleString()} {currency}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                        {TREATMENT_ITEM_STATUS[item.status]}
                      </span>
                      {isDoctor && tp.status !== 6 && (user?.doctorId === tp.doctorId || user?.doctorId === item.assignedDoctorId) && item.status === 1 && (
                        <button type="button" onClick={() => handleUpdateItemStatus(tp.id, item.id, 2)} className="px-2 py-1 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer">
                          Start
                        </button>
                      )}
                      {isDoctor && tp.status !== 6 && (user?.doctorId === tp.doctorId || user?.doctorId === item.assignedDoctorId) && item.status !== 3 && item.status !== 4 && (
                        <>
                          <button type="button" onClick={() => handleUpdateItemStatus(tp.id, item.id, 3)} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
                            Mark Completed
                          </button>
                          <button type="button" onClick={() => handleUpdateItemStatus(tp.id, item.id, 4)} className="px-2 py-1 rounded bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer">
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prescriptions Tab */}
      {tab === 'prescriptions' && isClinicalRead && (
        <div className="space-y-5">
          {isDoctor && (
            <form onSubmit={handleCreateRx} className="no-print bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Pill className="w-4 h-4 text-teal-600" /> Issue Prescription
                </h2>
                <button
                  type="button"
                  onClick={() => setRxItems([...rxItems, { medicationName: '', dosage: '', frequency: '', durationDays: 5, instructions: '' }])}
                  className="px-2.5 py-1 rounded bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  + Add Medication
                </button>
              </div>
              <div className="space-y-2">
                {rxItems.map((m, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                    <input required placeholder="Medication" value={m.medicationName} onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, medicationName: e.target.value } : r))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <input required placeholder="Dosage (500mg)" value={m.dosage} onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, dosage: e.target.value } : r))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <input required placeholder="Frequency (q8h)" value={m.frequency} onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, frequency: e.target.value } : r))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <input type="number" min={1} required value={m.durationDays} onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, durationDays: Number(e.target.value) } : r))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <div className="flex gap-1.5">
                      <input placeholder="Instructions" value={m.instructions} onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, instructions: e.target.value } : r))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                      {rxItems.length > 1 && (
                        <button type="button" onClick={() => setRxItems(rxItems.filter((_, i) => i !== idx))} className="text-rose-600 font-bold cursor-pointer">×</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <input placeholder="General Rx notes (optional)" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
                {submitting ? 'Issuing...' : 'Issue Prescription'}
              </button>
            </form>
          )}

          {printingRx && (
            <div className="bg-white p-8 rounded-xl border-2 border-slate-400 space-y-4">
              <div className="flex justify-between border-b pb-3">
                <div>
                  {clinicHeader && <div className="text-sm font-bold text-teal-800">{clinicHeader.clinicName}</div>}
                  <h2 className="text-lg font-bold">Dental Prescription — {printingRx.prescriptionNumber}</h2>
                  <p className="text-xs text-slate-500">Prescriber: {printingRx.doctorName} ({printingRx.doctorSpecialization})</p>
                  {clinicHeader && <p className="text-[11px] text-slate-400">{clinicHeader.address} · {clinicHeader.phone}</p>}
                </div>
                <div className="text-right text-xs">
                  <div className="font-bold">{printingRx.patientName}</div>
                  <div>{new Date(printingRx.issuedAtUtc).toLocaleDateString()}</div>
                  {patient?.allergies && (
                    <div className="mt-1 text-rose-700 font-bold">Allergy Warning: {patient.allergies}</div>
                  )}
                </div>
              </div>
              <ul className="divide-y text-sm">
                {printingRx.items.map((m) => (
                  <li key={m.id} className="py-2">
                    <strong>Rx: {m.medicationName} ({m.dosage})</strong> — {m.frequency} for {m.durationDays} days. {m.instructions}
                  </li>
                ))}
              </ul>
              <div className="no-print flex gap-2 justify-end">
                <button onClick={() => window.print()} className="px-4 py-1.5 rounded bg-slate-900 text-white text-xs font-semibold cursor-pointer">Print</button>
                <button onClick={() => setPrintingRx(null)} className="px-4 py-1.5 rounded bg-slate-100 text-xs font-semibold cursor-pointer">Close</button>
              </div>
            </div>
          )}

          {prescriptions.length === 0 ? (
            <div className="no-print bg-white p-6 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
              No prescriptions issued for this patient yet.
            </div>
          ) : prescriptions.map((rx) => (
            <div key={rx.id} className="no-print bg-white p-5 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-700 mr-2">{rx.prescriptionNumber}</span>
                  <span className="font-semibold text-slate-900">{rx.doctorName}</span>
                  <span className="text-xs text-slate-500 ml-2">{new Date(rx.issuedAtUtc).toLocaleDateString()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintingRx(rx)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Preview
                </button>
              </div>
              <ul className="divide-y divide-slate-100 text-sm">
                {rx.items.map((m) => (
                  <li key={m.id} className="py-1.5">
                    <strong>{m.medicationName}</strong> {m.dosage} — {m.frequency} for {m.durationDays} days
                    {m.instructions && <span className="text-slate-500"> ({m.instructions})</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Attachments Tab */}
      {tab === 'attachments' && !isAccountantOnly && (
        <div className="space-y-4">
          <form onSubmit={handleUpload} className="bg-white p-5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {Object.entries(ATTACHMENT_CATEGORIES)
                .filter(([k]) => isClinicalRead || Number(k) === 5 || Number(k) === 6)
                .map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf,.dcm"
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
            <button
              type="submit"
              disabled={!uploadFile || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              <Upload className="w-4 h-4" /> {submitting ? 'Uploading...' : 'Upload Secure File'}
            </button>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Magic-byte verified (.jpg, .png, .webp, .pdf, .dcm)
            </span>
          </form>

          {previewImgUrl && (
            <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4" onClick={() => { URL.revokeObjectURL(previewImgUrl); setPreviewImgUrl(null); }}>
              <div className="bg-white p-3 rounded-xl max-w-3xl max-h-[85vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
                <img src={previewImgUrl} alt="Dental X-Ray Preview" className="max-h-[75vh] object-contain mx-auto" />
                <div className="text-right mt-2">
                  <button onClick={() => { URL.revokeObjectURL(previewImgUrl); setPreviewImgUrl(null); }} className="px-3 py-1 rounded bg-slate-900 text-white text-xs font-semibold cursor-pointer">Close</button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {attachments.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">No attachments uploaded yet.</div>
            ) : (
              attachments.map((att) => (
                <div key={att.id} className="p-4 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">{att.originalFileName}</div>
                    <div className="text-xs text-slate-500">
                      {ATTACHMENT_CATEGORIES[att.category]} · {(att.fileSizeBytes / 1024).toFixed(1)} KB · {new Date(att.uploadedAtUtc).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {att.contentType.startsWith('image/') && (
                      <button type="button" onClick={() => handlePreviewImage(att)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 cursor-pointer">
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownload(att)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    {isClinicalRead && (
                      <button type="button" onClick={() => handleDeleteAttachment(att.id)} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer" title="Delete Attachment">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Patient Invoices Tab */}
      {tab === 'invoices' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paid</th>
                <th className="px-4 py-3">Balance</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">No invoices for this patient yet.</td></tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{inv.issuedAtUtc ? new Date(inv.issuedAtUtc).toLocaleDateString() : 'Draft'}</td>
                    <td className="px-4 py-3 font-semibold">{inv.totalAmount.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3 text-emerald-700">{inv.paidAmount.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3 font-bold text-amber-700">{inv.balanceDue.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${INVOICE_STATUS[inv.status]?.color}`}>
                        {INVOICE_STATUS[inv.status]?.label}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
