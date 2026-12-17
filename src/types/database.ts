export type UserRole = "admin" | "doctor" | "staff";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Doctor {
  id: string;
  profile_id: string;
  department_id: string | null;
  full_name: string;
  display_name_mr: string | null;
  qualification: string;
  qualification_mr: string | null;
  registration_number: string;
  specialization: string | null;
  phone: string | null;
  email: string | null;
  signature_storage_path: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  departments?: { name: string } | null;
}

export interface StaffMember {
  id: string;
  profile_id: string;
  department_id: string | null;
  full_name: string;
  designation: string;
  employee_code: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HospitalSettings {
  id: number;
  hospital_name: string;
  hospital_name_mr: string;
  tagline: string;
  logo_storage_path: string | null;
  address: string;
  address_mr: string;
  phone: string;
  email: string | null;
  registration_number: string | null;
  clinic_timings_mr: string;
  clinic_timings_en: string;
  footer_highlight_mr: string;
  footer_services_line1_mr: string;
  footer_services_line2_mr: string;
  prescription_header_note: string | null;
  prescription_footer_note: string | null;
  paper_size: "A4" | "A5" | "Letter";
  default_printer_name: string | null;
  session_timeout_minutes: number;
  updated_at: string;
}

export interface Patient {
  id: string;
  patient_code: string;
  full_name: string;
  date_of_birth: string | null;
  age_years: number | null;
  gender: "Male" | "Female" | "Other";
  mobile: string;
  alternate_mobile: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pin_code: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  blood_group: string | null;
  known_allergies: string | null;
  existing_conditions: string | null;
  registration_date: string;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DuplicatePatientMatch {
  id: string;
  patient_code: string;
  full_name: string;
  mobile: string;
  gender: string;
  age_years: number | null;
  date_of_birth: string | null;
  city: string | null;
  match_reason: string;
}

export type AppointmentStatus =
  | "Scheduled"
  | "Checked-in"
  | "In Consultation"
  | "Completed"
  | "Cancelled"
  | "No-show";

export interface Appointment {
  id: string;
  appointment_code: string;
  patient_id: string;
  doctor_id: string;
  appointment_date: string;
  appointment_time: string | null;
  token_number: number | null;
  visit_type: "Consultation" | "Follow-up" | "Procedure" | "Emergency";
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  created_at: string;
  patients?: Pick<Patient, "id" | "patient_code" | "full_name" | "mobile" | "age_years" | "gender">;
  doctors?: Pick<Doctor, "id" | "full_name" | "qualification">;
}

export interface Consultation {
  id: string;
  consultation_code: string;
  patient_id: string;
  doctor_id: string;
  appointment_id: string | null;
  consultation_date: string;
  status: "draft" | "completed" | "cancelled";
  chief_complaint: string | null;
  symptoms: string | null;
  diagnosis: string | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  pulse_rate: number | null;
  temperature_f: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  spo2: number | null;
  clinical_notes: string | null;
  created_at: string;
  updated_at: string;
  patients?: Pick<Patient, "id" | "patient_code" | "full_name" | "mobile" | "age_years" | "gender" | "known_allergies" | "existing_conditions">;
  doctors?: Pick<Doctor, "id" | "full_name" | "qualification" | "registration_number" | "display_name_mr" | "qualification_mr">;
}

export interface MedicineCatalogueItem {
  id: string;
  medicine_name: string;
  generic_name: string | null;
  category: string | null;
  strength: string | null;
  dosage_form: string | null;
  default_dosage: string | null;
  default_frequency: string | null;
  default_duration: string | null;
  default_route: string | null;
  default_food_timing: string | null;
  default_instructions: string | null;
  is_active: boolean;
}

export interface MedicineTemplateItem {
  medicine_catalogue_id?: string | null;
  medicine_name: string;
  generic_name?: string | null;
  strength?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  quantity?: string | null;
  route?: string | null;
  food_timing?: string | null;
  instructions?: string | null;
  additional_notes?: string | null;
}

export interface MedicineTemplate {
  id: string;
  template_name: string;
  category: string | null;
  doctor_id: string | null;
  items: MedicineTemplateItem[];
  is_active: boolean;
}

export interface PrescriptionMedicine {
  id?: string;
  prescription_id?: string;
  medicine_catalogue_id?: string | null;
  sort_order: number;
  medicine_name: string;
  generic_name: string | null;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: string | null;
  route: string | null;
  food_timing: string | null;
  instructions: string | null;
  additional_notes: string | null;
}

export interface VitalsSnapshot {
  bp?: string;
  pulse?: string;
  temperature?: string;
  weight?: string;
  height?: string;
  spo2?: string;
}

export interface Prescription {
  id: string;
  prescription_code: string;
  consultation_id: string | null;
  patient_id: string;
  doctor_id: string;
  prescription_date: string;
  status: "draft" | "finalized" | "superseded";
  parent_prescription_id: string | null;
  amendment_reason: string | null;
  diagnosis: string | null;
  symptoms: string | null;
  allergies_snapshot: string | null;
  vitals_snapshot: VitalsSnapshot;
  clinical_notes: string | null;
  diet_restrictions: string | null;
  precautions: string | null;
  general_advice: string | null;
  additional_instructions: string | null;
  follow_up_date: string | null;
  hospital_snapshot: Partial<HospitalSettings> & { logo_data_url?: string };
  doctor_snapshot: Partial<Doctor> & { department_name?: string; signature_data_url?: string };
  patient_snapshot: Partial<Patient>;
  pdf_storage_path: string | null;
  print_count: number;
  last_printed_at: string | null;
  finalized_at: string | null;
  doctor_approved: boolean;
  created_at: string;
  updated_at: string;
  prescription_medicines?: PrescriptionMedicine[];
}

export interface PatientDocument {
  id: string;
  patient_id: string;
  consultation_id: string | null;
  title: string;
  document_type: string;
  storage_bucket: string;
  storage_path: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DashboardStats {
  totalPatients: number;
  todayPatients: number;
  totalDoctors: number;
  todayConsultations: number;
  totalPrescriptions: number;
  pendingAppointments: number;
}
