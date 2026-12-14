export type RoleName = 'Admin' | 'Receptionist' | 'Doctor' | 'Accountant' | 'Patient';

export interface UserSummary {
  id: number;
  email: string;
  fullName: string;
  isActive: boolean;
  roles: RoleName[];
  doctorId: number | null;
  patientId?: number | null;
  createdAtUtc: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAtUtc: string;
  user: UserSummary;
}

export interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ProblemDetailsError {
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string[]>;
}

export interface PatientSummary {
  id: number;
  patientCode: string;
  fullName: string;
  dateOfBirth: string;
  gender: number;
  phone: string;
  email: string | null;
  hasMedicalAlerts: boolean;
  isActive: boolean;
  createdAtUtc: string;
}

export interface PatientDetail {
  id: number;
  patientCode: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: number;
  phone: string;
  alternatePhone: string | null;
  email: string | null;
  nationalId: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  allergies: string | null;
  chronicConditions: string | null;
  medicalNotes: string | null;
  hasMedicalAlerts: boolean;
  isActive: boolean;
  rowVersion: string;
  createdAtUtc: string;
}

export interface PatientOverview {
  patient: PatientDetail;
  totalAppointments: number;
  upcomingAppointments: number;
  completedVisits: number;
  activeTreatmentPlans: number;
  totalBilledAmount: number;
  totalPaidAmount: number;
  outstandingBalance: number;
  recentAppointments: {
    id: number;
    startAtUtc: string;
    durationMinutes: number;
    doctorName: string;
    visitType: string;
    status: number;
  }[];
}

export interface PatientAttachment {
  id: number;
  patientId: number;
  medicalRecordId: number | null;
  category: number;
  originalFileName: string;
  contentType: string;
  fileSizeBytes: number;
  notes: string | null;
  uploadedAtUtc: string;
}

export interface DoctorSchedule {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  defaultOperatoryId: number | null;
  defaultOperatoryName: string | null;
  isActive: boolean;
}

export interface Doctor {
  id: number;
  userId: number;
  doctorCode: string;
  fullName: string;
  specialization: string;
  licenseNumber: string;
  phone: string;
  consultationFee: number;
  colorHex: string;
  isActive: boolean;
  schedules: DoctorSchedule[];
}

export interface Operatory {
  id: number;
  roomCode: string;
  name: string;
  isActive: boolean;
}

export interface Appointment {
  id: number;
  patientId: number;
  patientCode: string;
  patientName: string;
  patientPhone: string;
  patientHasMedicalAlerts: boolean;
  doctorId: number;
  doctorName: string;
  doctorSpecialization?: string;
  doctorColorHex: string;
  operatoryId: number | null;
  operatoryName: string | null;
  treatmentItemId: number | null;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  status: number;
  visitType: string;
  notes: string | null;
  cancellationReason: string | null;
  checkedInAtUtc: string | null;
  completedAtUtc: string | null;
  rowVersion: string;
  createdAtUtc: string;
}

export interface ToothCatalog {
  toothNumber: number;
  quadrant: number;
  positionInQuadrant: number;
  dentitionType: number; // 1=Permanent, 2=Deciduous
  arch: number; // 1=Maxillary, 2=Mandibular
  name: string;
  isPosterior: boolean;
}

export interface ToothCondition {
  id: number;
  toothNumber: number;
  conditionType: number;
  surfaceMesial: boolean;
  surfaceDistal: boolean;
  surfaceOcclusalIncisal: boolean;
  surfaceBuccalFacial: boolean;
  surfaceLingualPalatal: boolean;
  surfaceCode: string | null;
  severity: number | null;
  notes: string | null;
  recordedByDoctorId: number;
  recordedByDoctorName: string;
  medicalRecordId: number | null;
  isCurrent: boolean;
  recordedAtUtc: string;
  supersededAtUtc: string | null;
}

export interface ToothState {
  tooth: ToothCatalog;
  activeConditions: ToothCondition[];
  diagnoses: {
    diagnosisId: number;
    medicalRecordId: number;
    surfaces: string | null;
    code: string | null;
    description: string;
    severity: number;
    createdAtUtc: string;
  }[];
  treatmentItems: {
    treatmentItemId: number;
    treatmentPlanId: number;
    procedureName: string;
    surfaces: string | null;
    status: number;
    netPrice: number;
    completedAtUtc: string | null;
  }[];
}

export interface PatientDentalChart {
  patientId: number;
  patientCode: string;
  patientName: string;
  asOfUtc: string | null;
  teeth: ToothState[];
}

export interface ToothHistory {
  patientId: number;
  tooth: ToothCatalog;
  conditionTimeline: ToothCondition[];
  diagnoses: ToothState['diagnoses'];
  procedures: ToothState['treatmentItems'];
}

export interface MedicalRecord {
  id: number;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  appointmentId: number | null;
  visitDateUtc: string;
  chiefComplaint: string;
  medicalHistoryUpdate: string | null;
  examinationFindings: string;
  clinicalNotes: string | null;
  status: number; // 1=Draft, 2=Finalized
  finalizedAtUtc: string | null;
  rowVersion: string;
  diagnoses: {
    id: number;
    toothNumber: number | null;
    surfaces: string | null;
    code: string | null;
    description: string;
    severity: number;
    createdAtUtc: string;
  }[];
  addenda: {
    id: number;
    authorDoctorId: number;
    authorDoctorName: string;
    addendumNote: string;
    createdAtUtc: string;
  }[];
}

export interface Procedure {
  id: number;
  code: string;
  name: string;
  category: number;
  defaultDurationMinutes: number;
  defaultPrice: number;
  requiresTooth: boolean;
  requiresSurface: boolean;
  isActive: boolean;
}

export interface TreatmentItem {
  id: number;
  procedureId: number;
  procedureCode: string;
  procedureNameSnapshot: string;
  assignedDoctorId: number | null;
  assignedDoctorName: string | null;
  toothNumber: number | null;
  surfaces: string | null;
  unitPrice: number;
  discountAmount: number;
  netPrice: number;
  priorityOrder: number;
  status: number;
  isInvoiced: boolean;
  completedAtUtc: string | null;
  notes: string | null;
}

export interface TreatmentPlan {
  id: number;
  planNumber: string;
  patientId: number;
  patientCode: string;
  patientName: string;
  doctorId: number;
  doctorName: string;
  title: string;
  clinicalNotes: string | null;
  status: number;
  totalEstimatedAmount: number;
  completionPercentage: number;
  createdAtUtc: string;
  completedAtUtc: string | null;
  rowVersion: string;
  items: TreatmentItem[];
}

export interface Prescription {
  id: number;
  prescriptionNumber: string;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  doctorSpecialization: string;
  medicalRecordId: number | null;
  appointmentId: number | null;
  issuedAtUtc: string;
  notes: string | null;
  items: {
    id: number;
    medicationName: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    quantity: string | null;
    instructions: string | null;
  }[];
}

export interface Payment {
  id: number;
  paymentNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  amount: number;
  paymentMethod: number;
  referenceNumber: string | null;
  isReversal: boolean;
  reversedPaymentId: number | null;
  paidAtUtc: string;
  notes: string | null;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  patientId: number;
  patientCode: string;
  patientName: string;
  treatmentPlanId: number | null;
  status: number;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  issuedAtUtc: string | null;
  dueDate: string | null;
  voidReason: string | null;
  notes: string | null;
  rowVersion: string;
  createdAtUtc: string;
  items: {
    id: number;
    treatmentItemId: number | null;
    procedureId: number | null;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    isVoided: boolean;
  }[];
  payments: Payment[];
}

export interface DashboardSummary {
  totalPatients: number | null;
  newPatientsThisMonth: number | null;
  todayTotalAppointments: number;
  todayScheduledCount: number;
  todayConfirmedCount: number;
  todayCheckedInCount: number;
  todayCompletedCount: number;
  todayCancelledCount: number;
  todayNoShowCount: number;
  monthlyBilledRevenue: number | null;
  monthlyCollectedRevenue: number | null;
  totalOutstandingBalance: number | null;
}

export interface RevenueReport {
  fromUtc: string;
  toUtc: string;
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  series: { period: string; billedAmount: number; collectedAmount: number }[];
  byPaymentMethod: { method: number; totalAmount: number; transactionCount: number }[];
}

export interface DoctorPerformance {
  doctorId: number;
  doctorCode: string;
  doctorName: string;
  specialization: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  noShowAppointments: number;
  noShowRatePercent: number;
  completedProcedures: number;
  completedTreatmentValue: number;
}

export interface Employee {
  id: number;
  userId: number | null;
  employeeCode: string;
  fullName: string;
  jobTitle: string;
  phone: string;
  email: string | null;
  hireDate: string;
  baseSalary: number;
  isActive: boolean;
  createdAtUtc: string;
}

export interface ClinicSettings {
  id: number;
  clinicName: string;
  phone: string;
  email: string | null;
  address: string;
  taxRegistrationNumber: string | null;
  timeZoneId: string;
  defaultSlotMinutes: number;
  currencyCode: string;
  defaultTaxRatePercent: number;
}

export interface AuditLog {
  id: number;
  userId: number | null;
  action: string;
  entityName: string;
  entityId: string | null;
  ipAddress: string | null;
  timestampUtc: string;
}

export const APPOINTMENT_STATUS: Record<number, { label: string; color: string }> = {
  1: { label: 'Scheduled', color: 'bg-sky-100 text-sky-800 border-sky-200' },
  2: { label: 'Confirmed', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  3: { label: 'Checked In', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  4: { label: 'Completed', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  5: { label: 'Cancelled', color: 'bg-slate-200 text-slate-600 border-slate-300' },
  6: { label: 'No Show', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  7: { label: 'Rejected', color: 'bg-rose-100 text-rose-800 border-rose-200' }
};

export const DENTAL_SPECIALTIES = [
  'General Dentistry',
  'Orthodontics',
  'Endodontics',
  'Periodontics',
  'Oral Surgery',
  'Pediatric Dentistry',
  'Prosthodontics',
  'Cosmetic Dentistry'
] as const;

export const DENTAL_SERVICES = [
  'Dental Examination',
  'Teeth Cleaning',
  'Tooth Filling',
  'Root Canal Treatment',
  'Tooth Extraction',
  'Dental Crowns',
  'Dental Bridges',
  'Orthodontic Treatment',
  'Dental Implants',
  'Teeth Whitening'
] as const;

export const TOOTH_CONDITIONS: Record<number, { label: string; fill: string; badge: string }> = {
  1: { label: 'Healthy', fill: '#f8fafc', badge: 'bg-emerald-50 text-emerald-700' },
  2: { label: 'Caries', fill: '#ef4444', badge: 'bg-red-100 text-red-800' },
  3: { label: 'Filled', fill: '#2563eb', badge: 'bg-blue-100 text-blue-800' },
  4: { label: 'Crown', fill: '#f59e0b', badge: 'bg-amber-100 text-amber-800' },
  5: { label: 'Bridge', fill: '#d97706', badge: 'bg-orange-100 text-orange-800' },
  6: { label: 'Implant', fill: '#0d9488', badge: 'bg-teal-100 text-teal-800' },
  7: { label: 'Root Canal', fill: '#8b5cf6', badge: 'bg-violet-100 text-violet-800' },
  8: { label: 'Fractured', fill: '#f97316', badge: 'bg-orange-100 text-orange-800' },
  9: { label: 'Missing', fill: '#94a3b8', badge: 'bg-slate-200 text-slate-700' },
  10: { label: 'Extracted', fill: '#64748b', badge: 'bg-slate-300 text-slate-800' },
  11: { label: 'Impacted', fill: '#ec4899', badge: 'bg-pink-100 text-pink-800' },
  12: { label: 'Sealant', fill: '#06b6d4', badge: 'bg-cyan-100 text-cyan-800' },
  13: { label: 'Abscess', fill: '#991b1b', badge: 'bg-rose-200 text-rose-900' }
};

export const INVOICE_STATUS: Record<number, { label: string; color: string }> = {
  1: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  2: { label: 'Issued', color: 'bg-blue-100 text-blue-800' },
  3: { label: 'Partially Paid', color: 'bg-amber-100 text-amber-800' },
  4: { label: 'Paid', color: 'bg-emerald-100 text-emerald-800' },
  5: { label: 'Voided', color: 'bg-rose-100 text-rose-700' }
};

export const PAYMENT_METHODS: Record<number, string> = {
  1: 'Cash',
  2: 'Credit Card',
  3: 'Debit Card',
  4: 'Bank Transfer',
  5: 'Mobile Wallet',
  6: 'Insurance'
};

export const TREATMENT_PLAN_STATUS: Record<number, string> = {
  1: 'Draft',
  2: 'Proposed',
  3: 'Approved',
  4: 'In Progress',
  5: 'Completed',
  6: 'Cancelled'
};

export const TREATMENT_ITEM_STATUS: Record<number, string> = {
  1: 'Planned',
  2: 'In Progress',
  3: 'Completed',
  4: 'Cancelled'
};

export const ATTACHMENT_CATEGORIES: Record<number, string> = {
  1: 'X-Ray',
  2: 'Panoramic',
  3: 'CBCT',
  4: 'Lab Report',
  5: 'Consent Form',
  6: 'ID Document',
  7: 'Other'
};

// MediCare Role-Aware Smart Dental Assistant DTOs
export type AssistantRoleMode = 'Guest' | 'Patient' | 'Doctor' | 'Disabled';

export interface ChatStructuredAction {
  type:
    | 'quick_search_dentists'
    | 'quick_check_status'
    | 'select_dentist'
    | 'change_date'
    | 'select_slot'
    | 'confirm_booking'
    | 'cancel_booking'
    | 'doctor_schedule'
    | 'doctor_appointments'
    | 'doctor_appointment_details';
  dentistId?: number;
  date?: string;
  slotToken?: string;
  service?: string;
  notes?: string;
  specialty?: string;
  idempotencyKey?: string;
  filter?: string;
  appointmentId?: number;
}

export interface ChatTurnRequest {
  conversationId: string | null;
  message: string | null;
  language?: string;
  action?: ChatStructuredAction | null;
}

export interface AssistantDentistCard {
  dentistId: number;
  doctorCode: string;
  fullName: string;
  specialization: string;
  consultationFee: number;
  currencyCode: string;
  workingDaysSummary: string[];
}

export interface AssistantSlotOption {
  slotToken: string;
  dentistId: number;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  clinicDate: string;
  displayTime: string;
}

export interface AssistantBookingSummary {
  draftId: string;
  idempotencyKey: string;
  dentistId: number;
  dentistName: string;
  dentalSpecialty: string;
  slotToken: string;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  clinicDate: string;
  displayTime: string;
  service: string;
  notes: string | null;
  expiresAtUtc: string;
}

export interface AssistantAppointmentItem {
  appointmentId: number;
  dentistId: number;
  dentistName: string;
  dentalSpecialty: string;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  clinicDate: string;
  displayTime: string;
  status: number;
  service: string;
  cancellationReason: string | null;
}

export interface AssistantDoctorScheduleSummary {
  clinicDate: string;
  totalCount: number;
  pendingCount: number;
  confirmedCount: number;
  checkedInCount: number;
  completedCount: number;
  cancelledCount: number;
  workingHours: string[];
}

export interface AssistantDoctorAppointmentItem {
  appointmentId: number;
  clinicDate: string;
  startTimeDisplay: string;
  endTimeDisplay: string;
  durationMinutes: number;
  status: number;
  service: string;
  operatoryName: string | null;
  patientDisplayName: string;
  hasNotes: boolean;
}

export interface AssistantDoctorAppointmentDetail {
  appointmentId: number;
  clinicDate: string;
  startTimeDisplay: string;
  endTimeDisplay: string;
  durationMinutes: number;
  status: number;
  service: string;
  operatoryName: string | null;
  patientDisplayName: string;
  patientCode: string;
  notes: string | null;
  cancellationReason: string | null;
}

export interface ChatSessionInfoDto {
  roleMode: AssistantRoleMode;
  isEnabled: boolean;
  language: string;
  welcomeMessage: string;
  quickSuggestions: string[];
}

export interface ChatTurnResponse {
  conversationId: string;
  language: string;
  reply: string;
  stage: string;
  engineMode: string;
  geminiDegraded: boolean;
  requiresLogin: boolean;
  fallbackNavigationUrl: string | null;
  dentists: AssistantDentistCard[] | null;
  slots: AssistantSlotOption[] | null;
  pendingBooking: AssistantBookingSummary | null;
  bookedAppointment: AssistantAppointmentItem | null;
  appointments: AssistantAppointmentItem[] | null;
  quickSuggestions: string[] | null;
  roleMode: AssistantRoleMode;
  doctorScheduleSummary: AssistantDoctorScheduleSummary | null;
  doctorAppointments: AssistantDoctorAppointmentItem[] | null;
  doctorAppointmentDetail: AssistantDoctorAppointmentDetail | null;
}
