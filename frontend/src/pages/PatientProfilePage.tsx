import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ClipboardList,
  CreditCard,
  Download,
  Edit2,
  Eye,
  FileImage,
  FileText,
  Lock,
  Pill,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  Upload,
  User
} from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../api/client';
import { FdiOdontogram } from '../components/FdiOdontogram';
import {
  Alert,
  AppointmentStatusBadge,
  Badge,
  Breadcrumb,
  Button,
  Card,
  CardHeader,
  Checkbox,
  CodePill,
  ConfirmDialog,
  DataTableContainer,
  EmptyState,
  FormField,
  IconButton,
  Input,
  InvoiceStatusBadge,
  LoadingState,
  MedicalSafetyBanner,
  Modal,
  Select,
  TabBar,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
  ToothBadge
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  Invoice,
  MedicalRecord,
  PagedResult,
  PatientAttachment,
  PatientDetail,
  PatientOverview,
  Prescription,
  Procedure,
  TreatmentPlan
} from '../types/api';
import {
  computeAgeYears,
  isValidFdiToothNumber,
  MAX_ATTACHMENT_BYTES,
  toLocalIsoDate,
  translateSpecialty
} from '../utils/clinical';

interface DiagnosisDraft {
  _rowId: string;
  toothNumber: string;
  surfaces: string;
  code: string;
  description: string;
  severity: number;
}

type ProfileTab =
  | 'overview'
  | 'odontogram'
  | 'records'
  | 'plans'
  | 'prescriptions'
  | 'attachments'
  | 'invoices';

const TREATMENT_PLAN_KEYS: Record<number, TranslationKey> = {
  1: 'status.treatmentPlan.1',
  2: 'status.treatmentPlan.2',
  3: 'status.treatmentPlan.3',
  4: 'status.treatmentPlan.4',
  5: 'status.treatmentPlan.5',
  6: 'status.treatmentPlan.6'
};

const TREATMENT_ITEM_KEYS: Record<number, TranslationKey> = {
  1: 'status.treatmentItem.1',
  2: 'status.treatmentItem.2',
  3: 'status.treatmentItem.3',
  4: 'status.treatmentItem.4'
};

const ATTACHMENT_CAT_KEYS: Record<number, TranslationKey> = {
  1: 'status.attachmentCategory.1',
  2: 'status.attachmentCategory.2',
  3: 'status.attachmentCategory.3',
  4: 'status.attachmentCategory.4',
  5: 'status.attachmentCategory.5',
  6: 'status.attachmentCategory.6',
  7: 'status.attachmentCategory.7'
};

function createEmptyDiagnosis(): DiagnosisDraft {
  return {
    _rowId: `dx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    toothNumber: '',
    surfaces: '',
    code: '',
    description: '',
    severity: 2
  };
}

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const patientId = Number(id);
  const isValidPatientId = Number.isInteger(patientId) && patientId > 0;
  const { user, hasRole } = useAuth();
  const {
    t,
    formatCurrency,
    formatDate,
    formatDateTime,
    formatFileSize,
    formatNumber
  } = useLanguage();

  const isDoctor = hasRole('Doctor');
  const isClinicalRead = hasRole('Doctor', 'Admin');
  const canEditPatient = hasRole('Admin', 'Receptionist', 'Doctor');
  const canManageAlerts = hasRole('Admin', 'Doctor');
  const isAccountantOnly = hasRole('Accountant') && !hasRole('Admin', 'Doctor', 'Receptionist');

  const [tab, setTab] = useState<ProfileTab>(isAccountantOnly ? 'plans' : 'overview');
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
  const [clinicHeader, setClinicHeader] = useState<{
    clinicName: string;
    phone: string;
    address: string;
    currencyCode?: string;
  } | null>(null);

  const [addendumRecordId, setAddendumRecordId] = useState<number | null>(null);
  const [addendumText, setAddendumText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'finalize'; recordId: number }
    | { kind: 'deleteAttachment'; att: PatientAttachment }
    | { kind: 'cancelPlanItem'; planId: number; itemId: number }
    | null
  >(null);
  const loadAbortRef = useRef<AbortController | null>(null);

  // Edit Patient Modal
  const [editingPatient, setEditingPatient] = useState(false);
  const [patForm, setPatForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 1,
    phone: '',
    alternatePhone: '',
    email: '',
    nationalId: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    allergies: '',
    chronicConditions: '',
    medicalNotes: '',
    isActive: true
  });

  // Medical Record Form (Create or Edit Draft — preserves ALL diagnoses)
  const [editingRecordId, setEditingRecordId] = useState<number | null>(null);
  const [editingRecordRowVersion, setEditingRecordRowVersion] = useState<string | null>(null);
  const [mrForm, setMrForm] = useState<{
    chiefComplaint: string;
    examinationFindings: string;
    clinicalNotes: string;
    finalizeNow: boolean;
    diagnoses: DiagnosisDraft[];
  }>({
    chiefComplaint: '',
    examinationFindings: '',
    clinicalNotes: '',
    finalizeNow: true,
    diagnoses: []
  });

  // Multi-item Treatment Plan Form
  const [planTitle, setPlanTitle] = useState('');
  const [planItems, setPlanItems] = useState<
    { procedureId: string; toothNumber: string; surfaces: string }[]
  >([{ procedureId: '', toothNumber: '', surfaces: '' }]);

  // Multi-medication Prescription Form
  const [rxNotes, setRxNotes] = useState('');
  const [rxItems, setRxItems] = useState([
    { medicationName: '', dosage: '', frequency: '', durationDays: 5, instructions: '' }
  ]);

  const [uploadCategory, setUploadCategory] = useState<number>(isClinicalRead ? 1 : 5);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(() => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    setError(null);
    if (!isValidPatientId) {
      setLoadingPatient(false);
      setNotFoundError(t('p360.invalidId'));
      setOverview(null);
      setPatientDetail(null);
      return;
    }
    setNotFoundError(null);
    setLoadingPatient(true);
    const onPatientError = (e: unknown) => {
      if (controller.signal.aborted) return;
      const msg = e instanceof Error ? e.message : t('p360.loadFailed');
      setNotFoundError(msg);
      setOverview(null);
      setPatientDetail(null);
      setLoadingPatient(false);
    };
    const onSectionError = (e: unknown) => {
      if (!controller.signal.aborted) {
        setError((prev) => prev ?? (e instanceof Error ? e.message : t('common.loadFailed')));
      }
    };

    if (!isAccountantOnly) {
      apiFetch<PatientOverview>(`/api/patients/${patientId}/overview`, { signal: controller.signal })
        .then((ov) => {
          if (controller.signal.aborted) return;
          setOverview(ov);
          setPatientDetail(ov.patient);
          setLoadingPatient(false);
        })
        .catch(onPatientError);
      apiFetch<PatientAttachment[]>(`/api/patients/${patientId}/attachments`, {
        signal: controller.signal
      })
        .then((res) => !controller.signal.aborted && setAttachments(res))
        .catch(onSectionError);
    } else {
      apiFetch<PatientDetail>(`/api/patients/${patientId}`, { signal: controller.signal })
        .then((p) => {
          if (controller.signal.aborted) return;
          setPatientDetail(p);
          setLoadingPatient(false);
        })
        .catch(onPatientError);
    }

    apiFetch<PagedResult<TreatmentPlan>>(`/api/treatment-plans?patientId=${patientId}&pageSize=50`, {
      signal: controller.signal
    })
      .then((r) => !controller.signal.aborted && setPlans(r.items))
      .catch(onSectionError);
    apiFetch<Procedure[]>('/api/procedures?isActive=true', { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setProcedures(res))
      .catch(onSectionError);
    apiFetch<PagedResult<Invoice>>(`/api/invoices?patientId=${patientId}&pageSize=50`, {
      signal: controller.signal
    })
      .then((r) => !controller.signal.aborted && setInvoices(r.items))
      .catch(onSectionError);
    apiFetch<{ clinicName: string; phone: string; address: string; currencyCode?: string }>(
      '/api/clinic/settings',
      { signal: controller.signal }
    )
      .then((res) => !controller.signal.aborted && setClinicHeader(res))
      .catch(() => {});

    if (isClinicalRead) {
      apiFetch<MedicalRecord[]>(`/api/patients/${patientId}/medical-records`, {
        signal: controller.signal
      })
        .then((res) => !controller.signal.aborted && setRecords(res))
        .catch(onSectionError);
      apiFetch<Prescription[]>(`/api/patients/${patientId}/prescriptions`, {
        signal: controller.signal
      })
        .then((res) => !controller.signal.aborted && setPrescriptions(res))
        .catch(onSectionError);
    }
  }, [patientId, isValidPatientId, isAccountantOnly, isClinicalRead, t]);

  useEffect(() => {
    setOverview(null);
    setPatientDetail(null);
    setRecords([]);
    setPlans([]);
    setPrescriptions([]);
    setAttachments([]);
    setInvoices([]);
    setPrintingRx(null);
    setEditingRecordId(null);
    setEditingRecordRowVersion(null);
    setAddendumRecordId(null);
    setAddendumText('');
    setUploadFile(null);
    loadAll();
    return () => {
      loadAbortRef.current?.abort();
    };
  }, [loadAll]);

  // Revoke previous/unmounted blob Object URLs to prevent memory leaks
  useEffect(() => {
    return () => {
      if (previewImgUrl) {
        URL.revokeObjectURL(previewImgUrl);
      }
    };
  }, [previewImgUrl]);

  const openEditPatient = () => {
    if (!overview) return;
    const p = overview.patient;
    setModalError(null);
    setPatForm({
      firstName: p.firstName,
      lastName: p.lastName,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      phone: p.phone,
      alternatePhone: p.alternatePhone ?? '',
      email: p.email ?? '',
      nationalId: p.nationalId ?? '',
      address: p.address ?? '',
      emergencyContactName: p.emergencyContactName ?? '',
      emergencyContactPhone: p.emergencyContactPhone ?? '',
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
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/patients/${patientId}`, {
        method: 'PUT',
        body: JSON.stringify({
          firstName: patForm.firstName.trim(),
          lastName: patForm.lastName.trim(),
          dateOfBirth: patForm.dateOfBirth,
          gender: patForm.gender,
          phone: patForm.phone.trim(),
          alternatePhone: patForm.alternatePhone.trim() || null,
          email: patForm.email.trim() || null,
          nationalId: patForm.nationalId.trim() || null,
          address: patForm.address.trim() || null,
          emergencyContactName: patForm.emergencyContactName.trim() || null,
          emergencyContactPhone: patForm.emergencyContactPhone.trim() || null,
          allergies: patForm.allergies.trim() || null,
          chronicConditions: patForm.chronicConditions.trim() || null,
          medicalNotes: patForm.medicalNotes.trim() || null,
          isActive: patForm.isActive,
          rowVersion: overview.patient.rowVersion
        })
      });
      setEditingPatient(false);
      setSuccessMsg(t('p360.patientUpdated'));
      loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('p360.patientUpdateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);

    const activeDiagnoses = mrForm.diagnoses.filter((d) => d.description.trim());
    for (const dx of activeDiagnoses) {
      if (dx.toothNumber.trim() && !isValidFdiToothNumber(dx.toothNumber)) {
        setError(t('p360.validationFdiTooth'));
        return;
      }
    }

    const diagnosesPayload = activeDiagnoses.map((d) => ({
      toothNumber: d.toothNumber.trim() ? Number(d.toothNumber.trim()) : null,
      surfaces: d.surfaces.trim() || null,
      code: d.code.trim() || null,
      description: d.description.trim(),
      severity: d.severity
    }));

    setSubmitting(true);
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
      setMrForm({
        chiefComplaint: '',
        examinationFindings: '',
        clinicalNotes: '',
        finalizeNow: true,
        diagnoses: []
      });
      setSuccessMsg(t('p360.recSavedSuccess'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.recSaveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const startEditDraft = (rec: MedicalRecord) => {
    setEditingRecordId(rec.id);
    setEditingRecordRowVersion(rec.rowVersion);
    setMrForm({
      chiefComplaint: rec.chiefComplaint,
      examinationFindings: rec.examinationFindings,
      clinicalNotes: rec.clinicalNotes ?? '',
      finalizeNow: false,
      diagnoses: rec.diagnoses.map((d) => ({
        _rowId: `dx-${d.id}`,
        toothNumber: d.toothNumber ? String(d.toothNumber) : '',
        surfaces: d.surfaces ?? '',
        code: d.code ?? '',
        description: d.description,
        severity: d.severity
      }))
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmAction || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      if (confirmAction.kind === 'finalize') {
        await apiFetch(`/api/medical-records/${confirmAction.recordId}/finalize`, { method: 'POST' });
        setSuccessMsg(t('p360.recFinalizedSuccess'));
      } else if (confirmAction.kind === 'deleteAttachment') {
        await apiFetch(`/api/patients/${patientId}/attachments/${confirmAction.att.id}`, {
          method: 'DELETE'
        });
        setSuccessMsg(t('p360.attDeletedSuccess'));
      } else {
        await apiFetch(
          `/api/treatment-plans/${confirmAction.planId}/items/${confirmAction.itemId}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: 4, notes: null })
          }
        );
        setSuccessMsg(t('p360.planItemUpdated'));
      }
      setConfirmAction(null);
      loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('common.loadFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAddendum = async (e: React.FormEvent, recordId: number) => {
    e.preventDefault();
    if (!addendumText.trim() || submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/medical-records/${recordId}/addenda`, {
        method: 'POST',
        body: JSON.stringify({ addendumNote: addendumText })
      });
      setAddendumRecordId(null);
      setAddendumText('');
      setSuccessMsg(t('p360.recAddendumAdded'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.recAddendumFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    for (const it of planItems) {
      if (it.toothNumber.trim() && !isValidFdiToothNumber(it.toothNumber)) {
        setError(t('p360.validationFdiTooth'));
        return;
      }
    }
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
            toothNumber: it.toothNumber.trim() ? Number(it.toothNumber.trim()) : null,
            surfaces: it.surfaces.trim() || null,
            customPrice: null,
            discountAmount: 0,
            priorityOrder: idx + 1,
            notes: null
          }))
        })
      });
      setPlanTitle('');
      setPlanItems([{ procedureId: '', toothNumber: '', surfaces: '' }]);
      setSuccessMsg(t('p360.planCreatedSuccess'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.planCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateItemStatus = async (planId: number, itemId: number, status: number) => {
    const key = `ti-${planId}-${itemId}`;
    if (busyKey === key) return;
    setError(null);
    setSuccessMsg(null);
    setBusyKey(key);
    try {
      await apiFetch(`/api/treatment-plans/${planId}/items/${itemId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes: null })
      });
      setSuccessMsg(t('p360.planItemUpdated'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.planItemUpdateFailed'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(t('p360.rxIssuedSuccess'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.rxIssueFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || submitting) return;
    setError(null);
    setSuccessMsg(null);
    if (uploadFile.size > MAX_ATTACHMENT_BYTES) {
      setError(t('p360.attFileTooLarge'));
      return;
    }
    setSubmitting(true);
    const fd = new FormData();
    fd.append('category', String(uploadCategory));
    fd.append('file', uploadFile);
    try {
      await apiFetch(`/api/patients/${patientId}/attachments`, { method: 'POST', body: fd });
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg(t('p360.attUploadedSuccess'));
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.attUploadFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (att: PatientAttachment) => {
    try {
      const blob = await apiDownloadBlob(
        `/api/patients/${patientId}/attachments/${att.id}/download`
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.originalFileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.attDownloadFailed'));
    }
  };

  const handlePreviewImage = async (att: PatientAttachment) => {
    try {
      const blob = await apiDownloadBlob(
        `/api/patients/${patientId}/attachments/${att.id}/download`
      );
      setPreviewImgUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.attPreviewFailed'));
    }
  };

  const closePreviewImage = () => {
    setPreviewImgUrl(null);
  };

  const patient = overview?.patient ?? patientDetail;
  const currency = clinicHeader?.currencyCode || 'EGP';
  const meaningfulAllergies =
    patient?.allergies &&
    !['none', 'n/a', 'nil', '-'].includes(patient.allergies.trim().toLowerCase())
      ? patient.allergies
      : null;
  const meaningfulChronic =
    patient?.chronicConditions &&
    !['none', 'n/a', 'nil', '-'].includes(patient.chronicConditions.trim().toLowerCase())
      ? patient.chronicConditions
      : null;

  const patientAge = patient ? computeAgeYears(patient.dateOfBirth) : null;

  if (loadingPatient && !patient) {
    return (
      <Card>
        <LoadingState label={t('p360.loading')} />
      </Card>
    );
  }

  if (notFoundError && !patient) {
    return (
      <Card className="max-w-lg mx-auto mt-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-alert-50 border border-alert-200 text-alert-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-bold text-ink-950">{t('p360.unavailableTitle')}</h1>
          <p className="text-sm text-ink-500">{notFoundError}</p>
        </div>
        <Link to="/patients">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="w-4 h-4 rtl:rotate-180" />}
          >
            {t('p360.backToRegistry')}
          </Button>
        </Link>
      </Card>
    );
  }

  const visibleTabs = [
    {
      id: 'overview' as const,
      label: t('p360.tabOverview'),
      icon: <User className="w-4 h-4" />,
      show: !isAccountantOnly
    },
    {
      id: 'odontogram' as const,
      label: t('p360.tabOdontogram'),
      icon: <Activity className="w-4 h-4" />,
      show: isClinicalRead
    },
    {
      id: 'records' as const,
      label: t('p360.tabRecords'),
      icon: <FileText className="w-4 h-4" />,
      count: records.length,
      show: isClinicalRead
    },
    {
      id: 'plans' as const,
      label: t('p360.tabPlans'),
      icon: <ClipboardList className="w-4 h-4" />,
      count: plans.length,
      show: true
    },
    {
      id: 'prescriptions' as const,
      label: t('p360.tabPrescriptions'),
      icon: <Pill className="w-4 h-4" />,
      count: prescriptions.length,
      show: isClinicalRead
    },
    {
      id: 'attachments' as const,
      label: t('p360.tabAttachments'),
      icon: <FileImage className="w-4 h-4" />,
      count: attachments.length,
      show: !isAccountantOnly
    },
    {
      id: 'invoices' as const,
      label: t('p360.tabInvoices'),
      icon: <CreditCard className="w-4 h-4" />,
      count: invoices.length,
      show: true
    }
  ]
    .filter((item) => item.show)
    .map(({ show: _s, ...rest }) => rest);

  return (
    <div className="space-y-6">
      {error && (
        <Alert className="no-print" variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert
          className="no-print"
          variant="success"
          dismissible
          onDismiss={() => setSuccessMsg(null)}
        >
          {successMsg}
        </Alert>
      )}

      {/* Pinned Clinical Patient Header + Medical Safety Alert Banner */}
      {patient && (
        <Card className="no-print space-y-4">
          <Breadcrumb
            items={[
              { label: t('nav.patients'), to: '/patients' },
              { label: `${patient.patientCode} · ${patient.firstName} ${patient.lastName}` }
            ]}
          />

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <CodePill code={patient.patientCode} />
                <h1 className="text-2xl font-bold text-ink-950 tracking-tight">
                  {patient.firstName} {patient.lastName}
                </h1>
                <Badge variant={patient.isActive ? 'success' : 'danger'} dot size="xs">
                  {patient.isActive ? t('common.active') : t('common.inactive')}
                </Badge>
                {canEditPatient && overview && (
                  <Button
                    size="xs"
                    variant="outline"
                    leftIcon={<Edit2 className="w-3 h-3" />}
                    onClick={openEditPatient}
                  >
                    {t('p360.editProfile')}
                  </Button>
                )}
                {hasRole('Admin', 'Receptionist') && (
                  <Link to={`/appointments?bookPatientId=${patient.id}`}>
                    <Button
                      size="xs"
                      variant="primary"
                      leftIcon={<Calendar className="w-3 h-3" />}
                    >
                      {t('p360.bookAppt')}
                    </Button>
                  </Link>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-ink-500">
                <span>
                  {formatDate(patient.dateOfBirth)}
                  {patientAge !== null && ` (${t('p360.ageYears', { age: formatNumber(patientAge) })})`}
                </span>
                <span className="inline-flex items-center gap-1.5 before:content-['·'] before:text-ink-300">
                  {patient.gender === 1 ? t('gender.1') : t('gender.2')}
                </span>
                <span className="inline-flex items-center gap-1.5 before:content-['·'] before:text-ink-300">
                  <span dir="ltr" className="dcms-tabular font-medium text-ink-700">
                    {patient.phone}
                  </span>
                </span>
                {patient.address && (
                  <span className="inline-flex items-center gap-1.5 before:content-['·'] before:text-ink-300">
                    {patient.address}
                  </span>
                )}
              </div>
            </div>

            {overview && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <div className="px-3.5 py-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-ink-500 font-medium">{t('p360.kpiVisits')}</div>
                  <div className="font-bold text-ink-950 text-sm dcms-tabular mt-0.5">
                    {formatNumber(overview.completedVisits)} / {formatNumber(overview.totalAppointments)}
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                  <div className="text-ink-500 font-medium">{t('p360.kpiActivePlans')}</div>
                  <div className="font-bold text-clinical-700 text-sm dcms-tabular mt-0.5">
                    {formatNumber(overview.activeTreatmentPlans)}
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-[10px] bg-caution-50 border border-caution-200">
                  <div className="text-caution-700 font-medium">{t('p360.kpiBalanceDue')}</div>
                  <div className="font-bold text-caution-700 text-sm dcms-tabular mt-0.5">
                    {formatCurrency(overview.outstandingBalance, currency)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <MedicalSafetyBanner
            allergies={meaningfulAllergies}
            chronicConditions={meaningfulChronic}
          />
        </Card>
      )}

      {/* Clinical Module Tabs */}
      <TabBar<ProfileTab>
        className="no-print"
        activeId={tab}
        onChange={(next) => {
          setTab(next);
          setError(null);
          setSuccessMsg(null);
        }}
        tabs={visibleTabs}
      />

      {/* ====================================================================
          TAB 1: OVERVIEW — PATIENT INFORMATION, MEDICAL HISTORY & APPOINTMENTS
         ==================================================================== */}
      {tab === 'overview' && overview && patient && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Patient Info & Baseline Medical History */}
          <Card className="lg:col-span-5 space-y-4">
            <CardHeader
              title={t('p360.demographicsTitle')}
              subtitle={t('p360.demographicsSubtitle')}
            />
            <dl className="divide-y divide-porcelain-200 text-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-ink-500">{t('patients.fieldPhone')}</dt>
                <dd dir="ltr" className="font-semibold text-ink-950 dcms-tabular">
                  {patient.phone}
                </dd>
              </div>
              {patient.email && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-ink-500">{t('patients.fieldEmail')}</dt>
                  <dd dir="ltr" className="font-medium text-ink-900 truncate">
                    {patient.email}
                  </dd>
                </div>
              )}
              {patient.nationalId && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-ink-500">{t('p360.fieldNationalId')}</dt>
                  <dd dir="ltr" className="font-mono text-ink-900 dcms-tabular">
                    {patient.nationalId}
                  </dd>
                </div>
              )}
              {(patient.emergencyContactName || patient.emergencyContactPhone) && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-ink-500">{t('p360.fieldEmergencyContact')}</dt>
                  <dd className="font-medium text-ink-900 text-end">
                    {patient.emergencyContactName}{' '}
                    {patient.emergencyContactPhone && (
                      <span dir="ltr" className="text-xs text-ink-500 dcms-tabular">
                        ({patient.emergencyContactPhone})
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div className="py-2.5 space-y-1">
                <dt className="text-xs font-bold uppercase tracking-wider text-alert-700">
                  {t('safety.allergies')}
                </dt>
                <dd className="text-sm text-ink-900">
                  {meaningfulAllergies ?? (
                    <span className="text-ink-400">{t('p360.noAllergies')}</span>
                  )}
                </dd>
              </div>
              <div className="py-2.5 space-y-1">
                <dt className="text-xs font-bold uppercase tracking-wider text-alert-700">
                  {t('safety.chronicConditions')}
                </dt>
                <dd className="text-sm text-ink-900">
                  {meaningfulChronic ?? (
                    <span className="text-ink-400">{t('p360.noChronic')}</span>
                  )}
                </dd>
              </div>
              <div className="py-2.5 space-y-1">
                <dt className="text-xs font-bold uppercase tracking-wider text-ink-500">
                  {t('p360.fieldMedicalNotes')}
                </dt>
                <dd className="text-sm text-ink-700 leading-relaxed">
                  {patient.medicalNotes || (
                    <span className="text-ink-400">{t('p360.noMedicalNotes')}</span>
                  )}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Recent & Upcoming Appointments */}
          <Card className="lg:col-span-7">
            <CardHeader
              title={t('p360.recentApptsTitle')}
              subtitle={t('p360.recentApptsSubtitle')}
            />
            {overview.recentAppointments.length === 0 ? (
              <EmptyState icon={<Calendar className="w-5 h-5" />} title={t('p360.noAppts')} />
            ) : (
              <div className="divide-y divide-porcelain-200">
                {overview.recentAppointments.map((a) => (
                  <div
                    key={a.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-950">
                        {a.visitType}{' '}
                        <span className="font-normal text-ink-500">· {a.doctorName}</span>
                      </div>
                      <div className="text-xs text-ink-500 dcms-tabular mt-0.5">
                        {formatDateTime(a.startAtUtc)} ·{' '}
                        {t('common.minutesShort', { count: formatNumber(a.durationMinutes) })}
                      </div>
                    </div>
                    <AppointmentStatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ====================================================================
          TAB 2: INTERACTIVE 52-TOOTH FDI ODONTOGRAM
         ==================================================================== */}
      {tab === 'odontogram' && isClinicalRead && (
        <FdiOdontogram patientId={patientId} canEdit={isDoctor} currency={currency} />
      )}

      {/* ====================================================================
          TAB 3: MEDICAL RECORDS (DRAFT, FINALIZE, IMMUTABLE ADDENDA)
         ==================================================================== */}
      {tab === 'records' && isClinicalRead && (
        <div className="space-y-6">
          {isDoctor && (
            <Card>
              <CardHeader
                title={
                  editingRecordId
                    ? t('p360.recFormEditTitle', { id: editingRecordId })
                    : t('p360.recFormNewTitle')
                }
                action={
                  editingRecordId && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setEditingRecordId(null);
                        setEditingRecordRowVersion(null);
                        setMrForm({
                          chiefComplaint: '',
                          examinationFindings: '',
                          clinicalNotes: '',
                          finalizeNow: true,
                          diagnoses: []
                        });
                      }}
                    >
                      {t('p360.recCancelEdit')}
                    </Button>
                  )
                }
              />

              <form onSubmit={handleSaveRecord} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField label={t('p360.recChiefComplaint')} htmlFor="mr-cc" required>
                    <Input
                      id="mr-cc"
                      required
                      placeholder={t('p360.recChiefComplaintPlaceholder')}
                      value={mrForm.chiefComplaint}
                      onChange={(e) => setMrForm({ ...mrForm, chiefComplaint: e.target.value })}
                    />
                  </FormField>
                  <FormField label={t('p360.recFindings')} htmlFor="mr-find" required>
                    <Input
                      id="mr-find"
                      required
                      placeholder={t('p360.recFindingsPlaceholder')}
                      value={mrForm.examinationFindings}
                      onChange={(e) =>
                        setMrForm({ ...mrForm, examinationFindings: e.target.value })
                      }
                    />
                  </FormField>
                </div>

                <div className="p-3.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-ink-700">{t('p360.recDiagSection')}</div>
                    <Button
                      size="xs"
                      variant="outline"
                      leftIcon={<Plus className="w-3 h-3" />}
                      onClick={() =>
                        setMrForm((prev) => ({
                          ...prev,
                          diagnoses: [...prev.diagnoses, createEmptyDiagnosis()]
                        }))
                      }
                    >
                      {t('p360.recAddDiagnosis')}
                    </Button>
                  </div>
                  {mrForm.diagnoses.length === 0 ? (
                    <div className="text-xs text-ink-500">{t('common.none')}</div>
                  ) : (
                    <div className="space-y-2.5">
                      {mrForm.diagnoses.map((dx) => (
                        <div key={dx._rowId} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <FormField label={t('p360.recDiagDesc')} className="sm:col-span-6">
                            <Input
                              placeholder={t('p360.recDiagDescPlaceholder')}
                              value={dx.description}
                              onChange={(e) =>
                                setMrForm((prev) => ({
                                  ...prev,
                                  diagnoses: prev.diagnoses.map((item) =>
                                    item._rowId === dx._rowId
                                      ? { ...item, description: e.target.value }
                                      : item
                                  )
                                }))
                              }
                            />
                          </FormField>
                          <FormField label={t('p360.recDiagTooth')} className="sm:col-span-2">
                            <Input
                              dir="ltr"
                              placeholder="36"
                              value={dx.toothNumber}
                              onChange={(e) =>
                                setMrForm((prev) => ({
                                  ...prev,
                                  diagnoses: prev.diagnoses.map((item) =>
                                    item._rowId === dx._rowId
                                      ? { ...item, toothNumber: e.target.value }
                                      : item
                                  )
                                }))
                              }
                            />
                          </FormField>
                          <FormField label={t('p360.recDiagSurfaces')} className="sm:col-span-3">
                            <Input
                              dir="ltr"
                              placeholder="MO"
                              value={dx.surfaces}
                              onChange={(e) =>
                                setMrForm((prev) => ({
                                  ...prev,
                                  diagnoses: prev.diagnoses.map((item) =>
                                    item._rowId === dx._rowId
                                      ? { ...item, surfaces: e.target.value }
                                      : item
                                  )
                                }))
                              }
                            />
                          </FormField>
                          <div className="sm:col-span-1 flex justify-end pb-0.5">
                            <IconButton
                              label={t('common.remove')}
                              variant="danger"
                              size="sm"
                              onClick={() =>
                                setMrForm((prev) => ({
                                  ...prev,
                                  diagnoses: prev.diagnoses.filter((item) => item._rowId !== dx._rowId)
                                }))
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <FormField label={t('p360.recNotes')} htmlFor="mr-notes">
                  <Textarea
                    id="mr-notes"
                    rows={2}
                    placeholder={t('p360.recNotesPlaceholder')}
                    value={mrForm.clinicalNotes}
                    onChange={(e) => setMrForm({ ...mrForm, clinicalNotes: e.target.value })}
                  />
                </FormField>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-porcelain-200">
                  <Checkbox
                    checked={mrForm.finalizeNow}
                    onChange={(e) => setMrForm({ ...mrForm, finalizeNow: e.target.checked })}
                    label={t('p360.recFinalizeCheckbox')}
                    description={t('p360.recFinalizeHint')}
                  />
                  <Button type="submit" variant="primary" loading={submitting}>
                    {editingRecordId ? t('p360.recUpdateDraftBtn') : t('p360.recSaveBtn')}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {records.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title={t('p360.recEmptyTitle')}
              description={t('p360.recEmptyDesc')}
            />
          ) : (
            <div className="space-y-4">
              {records.map((rec) => (
                <Card key={rec.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-base text-ink-950">{rec.chiefComplaint}</h3>
                      <div className="text-xs text-ink-500 mt-0.5 dcms-tabular">
                        {t('p360.recByDoctor', { doctor: rec.doctorName })} ·{' '}
                        {formatDateTime(rec.visitDateUtc)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={rec.status === 2 ? 'success' : 'warning'} dot size="xs">
                        {rec.status === 2 ? t('p360.recStatusFinalized') : t('p360.recStatusDraft')}
                      </Badge>
                      {isDoctor && rec.status === 1 && user?.doctorId === rec.doctorId && (
                        <>
                          <Button size="xs" variant="outline" onClick={() => startEditDraft(rec)}>
                            {t('p360.recEditDraft')}
                          </Button>
                          <Button
                            size="xs"
                            variant="success"
                            leftIcon={<Lock className="w-3 h-3" />}
                            onClick={() => {
                              setModalError(null);
                              setConfirmAction({ kind: 'finalize', recordId: rec.id });
                            }}
                          >
                            {t('p360.recFinalize')}
                          </Button>
                        </>
                      )}
                      {isDoctor && rec.status === 2 && (
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<Plus className="w-3 h-3" />}
                          onClick={() => {
                            setAddendumRecordId(addendumRecordId === rec.id ? null : rec.id);
                            setAddendumText('');
                          }}
                        >
                          {t('p360.recAddAddendum')}
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200 text-sm text-ink-900 space-y-1.5">
                    <div>
                      <span className="font-semibold text-ink-700">{t('p360.recFindings')}: </span>
                      <span>{rec.examinationFindings}</span>
                    </div>
                    {rec.clinicalNotes && (
                      <div className="text-ink-700 text-xs sm:text-sm">{rec.clinicalNotes}</div>
                    )}
                  </div>

                  {rec.diagnoses.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {rec.diagnoses.map((d) => (
                        <div
                          key={d.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-alert-50 border border-alert-200 text-xs text-alert-700 font-medium"
                        >
                          {d.toothNumber && (
                            <ToothBadge
                              toothNumber={d.toothNumber}
                              surfaces={d.surfaces}
                              variant="danger"
                            />
                          )}
                          <span>{d.description}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {addendumRecordId === rec.id && (
                    <form
                      onSubmit={(e) => void handleSubmitAddendum(e, rec.id)}
                      className="flex flex-wrap gap-2 pt-2 border-t border-porcelain-200"
                    >
                      <Input
                        aria-label={t('p360.recAddendumPlaceholder')}
                        required
                        value={addendumText}
                        onChange={(e) => setAddendumText(e.target.value)}
                        placeholder={t('p360.recAddendumPlaceholder')}
                        className="flex-1 min-w-[220px]"
                      />
                      <Button type="submit" size="sm" variant="primary" loading={submitting}>
                        {t('common.save')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setAddendumRecordId(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                    </form>
                  )}

                  {rec.addenda.length > 0 && (
                    <div className="pt-2 border-t border-porcelain-200 space-y-1.5">
                      {rec.addenda.map((a) => (
                        <div
                          key={a.id}
                          className="text-xs text-ink-700 bg-porcelain-50 border border-porcelain-200 px-3 py-2 rounded-[8px]"
                        >
                          <strong className="text-ink-950">
                            {t('p360.recAddendumLabel', { doctor: a.authorDoctorName })}:
                          </strong>{' '}
                          {a.addendumNote}{' '}
                          <span className="text-ink-400 dcms-tabular">
                            ({formatDateTime(a.createdAtUtc)})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 4: DENTAL TREATMENT PLANS
         ==================================================================== */}
      {tab === 'plans' && (
        <div className="space-y-6">
          {isDoctor && (
            <Card>
              <CardHeader
                title={t('p360.planCreateTitle')}
                action={
                  <Button
                    size="xs"
                    variant="outline"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setPlanItems([...planItems, { procedureId: '', toothNumber: '', surfaces: '' }])
                    }
                  >
                    {t('p360.planAddRow')}
                  </Button>
                }
              />
              <form onSubmit={handleCreatePlan} className="space-y-4">
                <FormField label={t('p360.planTitleLabel')} htmlFor="tp-title" required>
                  <Input
                    id="tp-title"
                    required
                    placeholder={t('p360.planTitlePlaceholder')}
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                  />
                </FormField>

                <div className="space-y-2">
                  {planItems.map((it, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200"
                    >
                      <div className="sm:col-span-6">
                        <Select
                          aria-label={t('p360.planSelectProc')}
                          required
                          value={it.procedureId}
                          onChange={(e) =>
                            setPlanItems(
                              planItems.map((row, i) =>
                                i === idx ? { ...row, procedureId: e.target.value } : row
                              )
                            )
                          }
                        >
                          <option value="">{t('p360.planSelectProc')}</option>
                          {procedures.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.code} — {pr.name} ({formatCurrency(pr.defaultPrice, currency)})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          aria-label={t('p360.recDiagTooth')}
                          dir="ltr"
                          placeholder={t('p360.recDiagTooth')}
                          value={it.toothNumber}
                          onChange={(e) =>
                            setPlanItems(
                              planItems.map((row, i) =>
                                i === idx ? { ...row, toothNumber: e.target.value } : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          aria-label={t('p360.recDiagSurfaces')}
                          dir="ltr"
                          placeholder={t('p360.recDiagSurfaces')}
                          value={it.surfaces}
                          onChange={(e) =>
                            setPlanItems(
                              planItems.map((row, i) =>
                                i === idx ? { ...row, surfaces: e.target.value } : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {planItems.length > 1 && (
                          <IconButton
                            label={t('common.remove')}
                            variant="danger"
                            size="sm"
                            onClick={() => setPlanItems(planItems.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    leftIcon={<Plus className="w-4 h-4" />}
                    loading={submitting}
                  >
                    {t('p360.planCreateBtn')}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {plans.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-5 h-5" />}
              title={t('p360.planEmptyTitle')}
              description={t('p360.planEmptyDesc')}
            />
          ) : (
            <div className="space-y-4">
              {plans.map((tp) => {
                const planStatusKey = TREATMENT_PLAN_KEYS[tp.status];
                return (
                  <Card key={tp.id} className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <CodePill code={tp.planNumber} />
                          <h3 className="font-bold text-base text-ink-950">{tp.title}</h3>
                        </div>
                        <div className="text-xs text-ink-500">
                          {t('p360.recByDoctor', { doctor: tp.doctorName })} ·{' '}
                          {formatDate(tp.createdAtUtc)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <Badge variant={tp.status === 5 ? 'success' : tp.status === 6 ? 'danger' : 'info'} dot>
                          {planStatusKey ? t(planStatusKey) : `#${tp.status}`}
                        </Badge>
                        <span className="font-bold text-sm text-ink-950 dcms-tabular">
                          {formatCurrency(tp.totalEstimatedAmount, currency)}
                        </span>
                      </div>
                    </div>

                    {/* Real Completion Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-ink-500 dcms-tabular">
                        <span>{t('p360.planProgress', { pct: formatNumber(tp.completionPercentage) })}</span>
                      </div>
                      <div className="h-2 bg-porcelain-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-clinical-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, tp.completionPercentage))}%` }}
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-porcelain-200 border-t border-porcelain-200">
                      {tp.items.map((item) => {
                        const itemStatusKey = TREATMENT_ITEM_KEYS[item.status];
                        const canDoctorAct =
                          isDoctor &&
                          tp.status !== 6 &&
                          (user?.doctorId === tp.doctorId || user?.doctorId === item.assignedDoctorId);

                        return (
                          <div
                            key={item.id}
                            className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-semibold text-ink-950">
                                {item.procedureNameSnapshot}
                              </span>
                              {item.toothNumber && (
                                <ToothBadge
                                  toothNumber={item.toothNumber}
                                  surfaces={item.surfaces}
                                  variant="primary"
                                />
                              )}
                              {item.isInvoiced && (
                                <Badge variant="success" size="xs">
                                  {t('p360.planInvoiced')}
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink-900 dcms-tabular">
                                {formatCurrency(item.netPrice, currency)}
                              </span>
                              <Badge
                                variant={
                                  item.status === 3
                                    ? 'success'
                                    : item.status === 2
                                    ? 'warning'
                                    : item.status === 4
                                    ? 'neutral'
                                    : 'info'
                                }
                                size="xs"
                              >
                                {itemStatusKey ? t(itemStatusKey) : `#${item.status}`}
                              </Badge>
                              {canDoctorAct && item.status === 1 && (
                                <Button
                                  size="xs"
                                  variant="outline"
                                  disabled={busyKey === `ti-${tp.id}-${item.id}`}
                                  onClick={() => void handleUpdateItemStatus(tp.id, item.id, 2)}
                                >
                                  {t('p360.planStart')}
                                </Button>
                              )}
                              {canDoctorAct && item.status !== 3 && item.status !== 4 && (
                                <>
                                  <Button
                                    size="xs"
                                    variant="success"
                                    disabled={busyKey === `ti-${tp.id}-${item.id}`}
                                    leftIcon={<Check className="w-3 h-3" />}
                                    onClick={() => void handleUpdateItemStatus(tp.id, item.id, 3)}
                                  >
                                    {t('p360.planComplete')}
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    disabled={busyKey === `ti-${tp.id}-${item.id}`}
                                    onClick={() => {
                                      setModalError(null);
                                      setConfirmAction({
                                        kind: 'cancelPlanItem',
                                        planId: tp.id,
                                        itemId: item.id
                                      });
                                    }}
                                  >
                                    {t('common.cancel')}
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 5: PRESCRIPTIONS & PRINT-CLEAN CLINICAL RX SHEET
         ==================================================================== */}
      {tab === 'prescriptions' && isClinicalRead && (
        <div className="space-y-6">
          {isDoctor && (
            <Card className="no-print">
              <CardHeader
                title={t('p360.rxIssueTitle')}
                action={
                  <Button
                    size="xs"
                    variant="outline"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setRxItems([
                        ...rxItems,
                        { medicationName: '', dosage: '', frequency: '', durationDays: 5, instructions: '' }
                      ])
                    }
                  >
                    {t('p360.rxAddMed')}
                  </Button>
                }
              />

              <form onSubmit={handleCreateRx} className="space-y-4">
                <div className="space-y-2.5">
                  {rxItems.map((m, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200"
                    >
                      <FormField label={t('p360.rxFieldMed')} required className="sm:col-span-3">
                        <Input
                          required
                          placeholder="Amoxicillin"
                          value={m.medicationName}
                          onChange={(e) =>
                            setRxItems(
                              rxItems.map((r, i) =>
                                i === idx ? { ...r, medicationName: e.target.value } : r
                              )
                            )
                          }
                        />
                      </FormField>
                      <FormField label={t('p360.rxFieldDosage')} required className="sm:col-span-2">
                        <Input
                          required
                          placeholder="500mg"
                          value={m.dosage}
                          onChange={(e) =>
                            setRxItems(
                              rxItems.map((r, i) =>
                                i === idx ? { ...r, dosage: e.target.value } : r
                              )
                            )
                          }
                        />
                      </FormField>
                      <FormField label={t('p360.rxFieldFreq')} required className="sm:col-span-2">
                        <Input
                          required
                          placeholder="q8h"
                          value={m.frequency}
                          onChange={(e) =>
                            setRxItems(
                              rxItems.map((r, i) =>
                                i === idx ? { ...r, frequency: e.target.value } : r
                              )
                            )
                          }
                        />
                      </FormField>
                      <FormField label={t('p360.rxFieldDays')} required className="sm:col-span-1">
                        <Input
                          type="number"
                          min={1}
                          required
                          value={m.durationDays}
                          onChange={(e) =>
                            setRxItems(
                              rxItems.map((r, i) =>
                                i === idx ? { ...r, durationDays: Number(e.target.value) } : r
                              )
                            )
                          }
                        />
                      </FormField>
                      <FormField label={t('p360.rxFieldInstr')} className="sm:col-span-3">
                        <Input
                          placeholder="After meals"
                          value={m.instructions}
                          onChange={(e) =>
                            setRxItems(
                              rxItems.map((r, i) =>
                                i === idx ? { ...r, instructions: e.target.value } : r
                              )
                            )
                          }
                        />
                      </FormField>
                      <div className="sm:col-span-1 flex justify-end pb-0.5">
                        {rxItems.length > 1 && (
                          <IconButton
                            label={t('common.remove')}
                            variant="danger"
                            size="sm"
                            onClick={() => setRxItems(rxItems.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <FormField label={t('p360.rxFieldNotes')} htmlFor="rx-notes">
                  <Input
                    id="rx-notes"
                    placeholder={t('p360.rxFieldNotesPlaceholder')}
                    value={rxNotes}
                    onChange={(e) => setRxNotes(e.target.value)}
                  />
                </FormField>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    leftIcon={<Pill className="w-4 h-4" />}
                    loading={submitting}
                  >
                    {t('p360.rxIssueBtn')}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Print-Clean Clinical Prescription Modal */}
          <Modal
            open={Boolean(printingRx)}
            onClose={() => setPrintingRx(null)}
            printable
            size="lg"
            title={printingRx ? `${t('p360.rxSheetTitle')} · ${printingRx.prescriptionNumber}` : ''}
            footer={
              <>
                <Button size="sm" variant="outline" onClick={() => setPrintingRx(null)}>
                  {t('common.close')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Printer className="w-4 h-4" />}
                  onClick={() => window.print()}
                >
                  {t('p360.rxPrintBtn')}
                </Button>
              </>
            }
          >
            {printingRx && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-porcelain-300 pb-4">
                  <div className="space-y-1">
                    {clinicHeader && (
                      <div className="text-sm font-bold text-clinical-700">
                        {clinicHeader.clinicName}
                      </div>
                    )}
                    <h2 className="text-xl font-bold text-ink-950">
                      {t('p360.rxSheetTitle')} ·{' '}
                      <span dir="ltr" className="font-mono">
                        {printingRx.prescriptionNumber}
                      </span>
                    </h2>
                    <p className="text-xs text-ink-500">
                      {t('p360.rxPrescriber')}: {printingRx.doctorName} ({translateSpecialty(t, printingRx.doctorSpecialization)})
                    </p>
                    {clinicHeader && (
                      <p className="text-xs text-ink-400">
                        {clinicHeader.address} · <span dir="ltr">{clinicHeader.phone}</span>
                      </p>
                    )}
                  </div>

                  <div className="text-xs space-y-1 text-end">
                    <div className="font-bold text-sm text-ink-950">{printingRx.patientName}</div>
                    <div className="text-ink-500 dcms-tabular">{formatDate(printingRx.issuedAtUtc)}</div>
                    {meaningfulAllergies && (
                      <div className="text-alert-700 font-bold">
                        {t('p360.rxAllergyWarning')}: {meaningfulAllergies}
                      </div>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-porcelain-200 text-sm">
                  {printingRx.items.map((m) => (
                    <li key={m.id} className="py-3 flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <strong className="text-ink-950">
                          Rx: {m.medicationName} ({m.dosage})
                        </strong>
                        {m.instructions && (
                          <div className="text-xs text-ink-500 mt-0.5">{m.instructions}</div>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-clinical-700 dcms-tabular">
                        {t('p360.rxDurationSummary', {
                          frequency: m.frequency,
                          days: formatNumber(m.durationDays)
                        })}
                      </span>
                    </li>
                  ))}
                </ul>

                {printingRx.notes && (
                  <div className="text-xs text-ink-700 pt-2 border-t border-porcelain-200">
                    {printingRx.notes}
                  </div>
                )}
              </div>
            )}
          </Modal>

          {prescriptions.length === 0 ? (
            <EmptyState
              className="no-print"
              icon={<Pill className="w-5 h-5" />}
              title={t('p360.rxEmptyTitle')}
              description={t('p360.rxEmptyDesc')}
            />
          ) : (
            <div className="no-print space-y-4">
              {prescriptions.map((rx) => (
                <Card key={rx.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CodePill code={rx.prescriptionNumber} />
                      <span className="font-bold text-ink-950">{rx.doctorName}</span>
                      <span className="text-xs text-ink-500 dcms-tabular">
                        {formatDate(rx.issuedAtUtc)}
                      </span>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      leftIcon={<Printer className="w-3.5 h-3.5" />}
                      onClick={() => setPrintingRx(rx)}
                    >
                      {t('p360.rxPrintPreview')}
                    </Button>
                  </div>

                  <ul className="divide-y divide-porcelain-200 text-sm border-t border-porcelain-200">
                    {rx.items.map((m) => (
                      <li key={m.id} className="py-2 flex flex-wrap justify-between gap-2">
                        <div>
                          <strong className="text-ink-950">{m.medicationName}</strong>{' '}
                          <span className="text-ink-700">{m.dosage}</span>
                          {m.instructions && (
                            <span className="text-xs text-ink-500"> · {m.instructions}</span>
                          )}
                        </div>
                        <span className="text-xs text-ink-500 dcms-tabular">
                          {t('p360.rxDurationSummary', {
                            frequency: m.frequency,
                            days: formatNumber(m.durationDays)
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 6: X-RAYS & CLINICAL ATTACHMENTS
         ==================================================================== */}
      {tab === 'attachments' && !isAccountantOnly && (
        <div className="space-y-5">
          <Card>
            <CardHeader title={t('p360.attUploadTitle')} />
            <form onSubmit={handleUpload} className="flex flex-wrap items-center gap-3">
              <Select
                aria-label={t('p360.attUploadTitle')}
                value={uploadCategory}
                onChange={(e) => setUploadCategory(Number(e.target.value))}
                className="w-full sm:w-52"
              >
                {Object.entries(ATTACHMENT_CAT_KEYS)
                  .filter(([k]) => isClinicalRead || Number(k) === 5 || Number(k) === 6)
                  .map(([k, key]) => (
                    <option key={k} value={k}>
                      {t(key)}
                    </option>
                  ))}
              </Select>
              <input
                ref={fileInputRef}
                aria-label={t('p360.attUploadBtn')}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,.dcm"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="text-sm text-ink-700 file:me-3 file:py-1.5 file:px-3 file:rounded-[8px] file:border file:border-porcelain-300 file:bg-porcelain-50 file:text-xs file:font-semibold file:text-ink-900 hover:file:bg-porcelain-100 cursor-pointer"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                leftIcon={<Upload className="w-4 h-4" />}
                disabled={!uploadFile}
                loading={submitting}
              >
                {t('p360.attUploadBtn')}
              </Button>
              <span className="text-xs text-ink-500 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-caution-700 shrink-0" />
                <span>{t('p360.attSecurityHint')}</span>
              </span>
            </form>
          </Card>

          {attachments.length === 0 ? (
            <EmptyState
              icon={<FileImage className="w-5 h-5" />}
              title={t('p360.attEmptyTitle')}
              description={t('p360.attEmptyDesc')}
            />
          ) : (
            <Card padding="none" className="divide-y divide-porcelain-200 overflow-hidden">
              {attachments.map((att) => {
                const catKey = ATTACHMENT_CAT_KEYS[att.category];
                return (
                  <div
                    key={att.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-950 truncate">
                        {att.originalFileName}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500 mt-1 dcms-tabular">
                        <Badge variant="neutral" size="xs">
                          {catKey ? t(catKey) : `#${att.category}`}
                        </Badge>
                        <span>{formatFileSize(att.fileSizeBytes)}</span>
                        <span>·</span>
                        <span>{formatDate(att.uploadedAtUtc)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {att.contentType.startsWith('image/') && (
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => void handlePreviewImage(att)}
                        >
                          {t('p360.attView')}
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                        onClick={() => void handleDownload(att)}
                      >
                        {t('p360.attDownload')}
                      </Button>
                      {isClinicalRead && (
                        <IconButton
                          label={t('common.delete')}
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setModalError(null);
                            setConfirmAction({ kind: 'deleteAttachment', att });
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 7: PATIENT INVOICES & BALANCE
         ==================================================================== */}
      {tab === 'invoices' && (
        <DataTableContainer>
          {/* Mobile Patient Invoices Cards (< md) */}
          <div className="md:hidden divide-y divide-porcelain-200/80">
            {invoices.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-ink-500">{t('p360.invEmpty')}</div>
            ) : (
              invoices.map((inv) => (
                <div key={inv.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <CodePill code={inv.invoiceNumber} />
                    <InvoiceStatusBadge status={inv.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200 p-2.5 dcms-tabular">
                    <div>
                      <div className="text-[11px] text-ink-500">{t('p360.invColTotal')}</div>
                      <div className={`font-bold ${inv.status === 5 ? 'text-ink-400 line-through' : 'text-ink-950'}`}>
                        {formatCurrency(inv.totalAmount, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-500">{t('p360.invColPaid')}</div>
                      <div className="font-bold text-healthy-700">{formatCurrency(inv.paidAmount, currency)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-500">{t('p360.invColBalance')}</div>
                      <div className={`font-bold ${inv.status === 5 ? 'text-ink-400' : 'text-caution-700'}`}>
                        {inv.status === 5 ? '—' : formatCurrency(inv.balanceDue, currency)}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('p360.invColNumber')}</TableHeaderCell>
                <TableHeaderCell>{t('p360.invColIssued')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('p360.invColTotal')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('p360.invColPaid')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('p360.invColBalance')}</TableHeaderCell>
                <TableHeaderCell>{t('common.status')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {invoices.length === 0 ? (
                <TableEmptyRow colSpan={6} message={t('p360.invEmpty')} />
              ) : (
                invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell>
                      <CodePill code={inv.invoiceNumber} />
                    </TableCell>
                    <TableCell muted className="dcms-tabular">
                      {inv.issuedAtUtc ? formatDate(inv.issuedAtUtc) : t('status.invoice.1')}
                    </TableCell>
                    <TableCell align="end" numeric className={inv.status === 5 ? 'text-ink-400 line-through' : undefined}>
                      {formatCurrency(inv.totalAmount, currency)}
                    </TableCell>
                    <TableCell align="end" numeric className="text-healthy-700">
                      {formatCurrency(inv.paidAmount, currency)}
                    </TableCell>
                    <TableCell align="end" numeric className={inv.status === 5 ? 'text-ink-400 font-bold' : 'text-caution-700 font-bold'}>
                      {inv.status === 5 ? '—' : formatCurrency(inv.balanceDue, currency)}
                    </TableCell>
                    <TableCell>
                      <InvoiceStatusBadge status={inv.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>
        </DataTableContainer>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => {
          if (!submitting) {
            setConfirmAction(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmAction}
        submitting={submitting}
        error={modalError}
        confirmVariant={confirmAction?.kind === 'finalize' ? 'success' : 'danger'}
        title={
          confirmAction?.kind === 'finalize'
            ? t('p360.recFinalize')
            : confirmAction?.kind === 'deleteAttachment'
            ? t('common.delete')
            : t('common.cancel')
        }
        description={
          confirmAction?.kind === 'finalize'
            ? t('p360.recFinalizeHint')
            : confirmAction?.kind === 'deleteAttachment'
            ? confirmAction.att.originalFileName
            : t('p360.planEmptyDesc')
        }
        confirmLabel={
          confirmAction?.kind === 'finalize'
            ? t('p360.recFinalize')
            : confirmAction?.kind === 'deleteAttachment'
            ? t('common.delete')
            : t('common.confirm')
        }
      />

      {/* ====================================================================
          MODALS: EDIT PATIENT DEMOGRAPHICS & MEDICAL HISTORY + IMAGE PREVIEW
         ==================================================================== */}
      <Modal
        open={editingPatient}
        onClose={() => {
          if (!submitting) {
            setEditingPatient(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('p360.editModalTitle')}
        description={t('p360.editModalDesc')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" disabled={submitting} onClick={() => setEditingPatient(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="p360-edit-patient-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('doctors.btnSaveChanges')}
            </Button>
          </>
        }
      >
        <form id="p360-edit-patient-form" onSubmit={handleSavePatient} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('patients.fieldFirstName')} htmlFor="ep-first" required>
              <Input
                id="ep-first"
                required
                value={patForm.firstName}
                onChange={(e) => setPatForm({ ...patForm, firstName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldLastName')} htmlFor="ep-last" required>
              <Input
                id="ep-last"
                required
                value={patForm.lastName}
                onChange={(e) => setPatForm({ ...patForm, lastName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldPhone')} htmlFor="ep-phone" required>
              <Input
                id="ep-phone"
                type="tel"
                dir="ltr"
                required
                value={patForm.phone}
                onChange={(e) => setPatForm({ ...patForm, phone: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldDob')} htmlFor="ep-dob" required>
              <Input
                id="ep-dob"
                type="date"
                max={toLocalIsoDate()}
                required
                value={patForm.dateOfBirth}
                onChange={(e) => setPatForm({ ...patForm, dateOfBirth: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldGender')} htmlFor="ep-gender" required>
              <Select
                id="ep-gender"
                value={patForm.gender}
                onChange={(e) => setPatForm({ ...patForm, gender: Number(e.target.value) })}
              >
                <option value={1}>{t('gender.1')}</option>
                <option value={2}>{t('gender.2')}</option>
              </Select>
            </FormField>
            <FormField label={t('patients.fieldEmail')} htmlFor="ep-email">
              <Input
                id="ep-email"
                type="email"
                dir="ltr"
                value={patForm.email}
                onChange={(e) => setPatForm({ ...patForm, email: e.target.value })}
              />
            </FormField>
            <FormField label={t('p360.fieldNationalId')} htmlFor="ep-natid">
              <Input
                id="ep-natid"
                dir="ltr"
                value={patForm.nationalId}
                onChange={(e) => setPatForm({ ...patForm, nationalId: e.target.value })}
              />
            </FormField>
            <FormField label={t('p360.fieldEmergencyContact')} htmlFor="ep-ec-name">
              <Input
                id="ep-ec-name"
                value={patForm.emergencyContactName}
                onChange={(e) => setPatForm({ ...patForm, emergencyContactName: e.target.value })}
              />
            </FormField>
            <FormField label={t('p360.fieldEmergencyPhone')} htmlFor="ep-ec-phone">
              <Input
                id="ep-ec-phone"
                type="tel"
                dir="ltr"
                value={patForm.emergencyContactPhone}
                onChange={(e) => setPatForm({ ...patForm, emergencyContactPhone: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldAddress')} htmlFor="ep-addr" className="sm:col-span-2">
              <Input
                id="ep-addr"
                value={patForm.address}
                onChange={(e) => setPatForm({ ...patForm, address: e.target.value })}
              />
            </FormField>
          </div>

          {canManageAlerts && (
            <div className="pt-4 border-t border-porcelain-200 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-alert-700 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{t('patients.safetySectionTitle')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label={t('patients.fieldAllergies')} htmlFor="ep-allergy">
                  <Input
                    id="ep-allergy"
                    value={patForm.allergies}
                    onChange={(e) => setPatForm({ ...patForm, allergies: e.target.value })}
                  />
                </FormField>
                <FormField label={t('patients.fieldConditions')} htmlFor="ep-chronic">
                  <Input
                    id="ep-chronic"
                    value={patForm.chronicConditions}
                    onChange={(e) => setPatForm({ ...patForm, chronicConditions: e.target.value })}
                  />
                </FormField>
                <FormField
                  label={t('p360.fieldMedicalNotes')}
                  htmlFor="ep-notes"
                  className="sm:col-span-2"
                >
                  <Textarea
                    id="ep-notes"
                    rows={2}
                    value={patForm.medicalNotes}
                    onChange={(e) => setPatForm({ ...patForm, medicalNotes: e.target.value })}
                  />
                </FormField>
              </div>
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(previewImgUrl)}
        onClose={closePreviewImage}
        title={t('p360.attPreviewModalTitle')}
        size="xl"
        footer={
          <Button variant="secondary" size="sm" onClick={closePreviewImage}>
            {t('common.close')}
          </Button>
        }
      >
        {previewImgUrl && (
          <img
            src={previewImgUrl}
            alt={t('p360.attPreviewModalTitle')}
            className="max-h-[70vh] object-contain mx-auto rounded-[10px]"
          />
        )}
      </Modal>
    </div>
  );
}
