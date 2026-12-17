-- Smile Care: Core Relational Schema & Performance Indexes (50,000+ patients ready)

-- 1. Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  code text UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Profiles (linked 1:1 with auth.users; role is stored only here & enforced by RLS)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'doctor', 'staff')),
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Doctors
CREATE TABLE IF NOT EXISTS public.doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  display_name_mr text,
  qualification text NOT NULL,
  qualification_mr text,
  registration_number text NOT NULL UNIQUE,
  specialization text,
  phone text,
  email text,
  signature_storage_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Staff
CREATE TABLE IF NOT EXISTS public.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  designation text NOT NULL DEFAULT 'Front Desk & Registration',
  employee_code text UNIQUE,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Hospital Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.hospital_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hospital_name text NOT NULL DEFAULT 'Smile Care Dental Clinic',
  hospital_name_mr text NOT NULL DEFAULT 'स्माईल केअर डेंटल क्लिनिक',
  tagline text NOT NULL DEFAULT 'We care for your smile....',
  logo_storage_path text,
  address text NOT NULL DEFAULT 'Mahatma Phule Sankul, Mahatma Phule Chowk, Sangola',
  address_mr text NOT NULL DEFAULT 'महात्मा फुले संकुल, महात्मा फुले चौक, सांगोला.',
  phone text NOT NULL DEFAULT '7770076505',
  email text,
  registration_number text,
  clinic_timings_mr text NOT NULL DEFAULT 'दवाखान्याची वेळ : स. १० ते रात्री ८.३० पर्यंत   साप्ताहिक सुट्टी : गुरूवार',
  clinic_timings_en text NOT NULL DEFAULT 'Clinic Timing: 10:00 AM to 8:30 PM | Weekly Holiday: Thursday',
  footer_highlight_mr text NOT NULL DEFAULT 'सौंदर्यवर्धक दंतरोपण उपचार : दातांवरील दाग काढणे, दातातील फटी बुजवणे, रूट कॅनाल, टीथ व्हाइटनींग',
  footer_services_line1_mr text NOT NULL DEFAULT 'स्माईल डिझाईन । डेंटल डायमंड । कृत्रिम दंतरोपण (इम्प्लांट) । वेडेवाकडे दात सरळ करणे । मुख कर्करोग चिकित्सा',
  footer_services_line2_mr text NOT NULL DEFAULT 'लेसर सर्जरीज् । लहान मुलांच्या सर्व डेंटल ट्रिटमेंट । मेटल फ्री सेरॅमिक दात (Emax CZAR) । तंबाखू व्यसनमुक्ती व उपचार',
  prescription_header_note text,
  prescription_footer_note text,
  paper_size text NOT NULL DEFAULT 'A4' CHECK (paper_size IN ('A4', 'A5', 'Letter')),
  default_printer_name text,
  session_timeout_minutes integer NOT NULL DEFAULT 60 CHECK (session_timeout_minutes BETWEEN 5 AND 720),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Patients (Indexed for 50,000+ records)
CREATE TABLE IF NOT EXISTS public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_code text NOT NULL UNIQUE,
  full_name text NOT NULL,
  date_of_birth date,
  age_years integer CHECK (age_years IS NULL OR (age_years >= 0 AND age_years <= 150)),
  gender text NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  mobile text NOT NULL,
  alternate_mobile text,
  address text,
  city text,
  state text,
  pin_code text,
  emergency_contact_name text,
  emergency_contact_phone text,
  blood_group text CHECK (blood_group IS NULL OR blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  known_allergies text,
  existing_conditions text,
  registration_date date NOT NULL DEFAULT current_date,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Appointments
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_code text NOT NULL UNIQUE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  appointment_date date NOT NULL,
  appointment_time time,
  token_number integer,
  visit_type text NOT NULL DEFAULT 'Consultation' CHECK (visit_type IN ('Consultation', 'Follow-up', 'Procedure', 'Emergency')),
  status text NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Checked-in', 'In Consultation', 'Completed', 'Cancelled', 'No-show')),
  reason text,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Consultations
CREATE TABLE IF NOT EXISTS public.consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_code text NOT NULL UNIQUE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  consultation_date timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed', 'cancelled')),
  chief_complaint text,
  symptoms text,
  diagnosis text,
  bp_systolic integer CHECK (bp_systolic IS NULL OR (bp_systolic BETWEEN 40 AND 300)),
  bp_diastolic integer CHECK (bp_diastolic IS NULL OR (bp_diastolic BETWEEN 20 AND 200)),
  pulse_rate integer CHECK (pulse_rate IS NULL OR (pulse_rate BETWEEN 20 AND 250)),
  temperature_f numeric(4,1) CHECK (temperature_f IS NULL OR (temperature_f BETWEEN 90.0 AND 110.0)),
  weight_kg numeric(5,2) CHECK (weight_kg IS NULL OR (weight_kg > 0 AND weight_kg <= 400)),
  height_cm numeric(5,1) CHECK (height_cm IS NULL OR (height_cm > 0 AND height_cm <= 300)),
  spo2 integer CHECK (spo2 IS NULL OR (spo2 BETWEEN 0 AND 100)),
  clinical_notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Medicine Catalogue
CREATE TABLE IF NOT EXISTS public.medicine_catalogue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medicine_name text NOT NULL,
  generic_name text,
  category text,
  strength text,
  dosage_form text DEFAULT 'Tablet',
  default_dosage text,
  default_frequency text,
  default_duration text,
  default_route text DEFAULT 'Oral',
  default_food_timing text DEFAULT 'After Food',
  default_instructions text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Saved Medicine Templates
CREATE TABLE IF NOT EXISTS public.medicine_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_name text NOT NULL,
  category text,
  doctor_id uuid REFERENCES public.doctors(id) ON DELETE CASCADE,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Prescriptions
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_code text NOT NULL UNIQUE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  prescription_date timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'superseded')),
  parent_prescription_id uuid REFERENCES public.prescriptions(id) ON DELETE SET NULL,
  amendment_reason text,
  diagnosis text,
  symptoms text,
  allergies_snapshot text,
  vitals_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  clinical_notes text,
  diet_restrictions text,
  precautions text,
  general_advice text,
  additional_instructions text,
  follow_up_date date,
  hospital_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  doctor_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  patient_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  pdf_storage_path text,
  print_count integer NOT NULL DEFAULT 0,
  last_printed_at timestamptz,
  finalized_at timestamptz,
  finalized_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  doctor_approved boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Prescription Medicines (Normalized line items)
CREATE TABLE IF NOT EXISTS public.prescription_medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  medicine_catalogue_id uuid REFERENCES public.medicine_catalogue(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 1,
  medicine_name text NOT NULL,
  generic_name text,
  strength text,
  dosage text,
  frequency text,
  duration text,
  quantity text,
  route text,
  food_timing text,
  instructions text,
  additional_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Patient Documents
CREATE TABLE IF NOT EXISTS public.patient_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  title text NOT NULL,
  document_type text NOT NULL DEFAULT 'Other' CHECK (document_type IN ('X-Ray', 'OPG', 'Lab Report', 'Prescription', 'Consent Form', 'Referral', 'Other')),
  storage_bucket text NOT NULL DEFAULT 'medical-documents',
  storage_path text NOT NULL,
  mime_type text,
  file_size_bytes bigint,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text,
  actor_name text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  summary text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Attach updated_at triggers
CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_doctors_updated_at BEFORE UPDATE ON public.doctors FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_staff_updated_at BEFORE UPDATE ON public.staff FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hospital_settings_updated_at BEFORE UPDATE ON public.hospital_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_patients_updated_at BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_consultations_updated_at BEFORE UPDATE ON public.consultations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_medicine_catalogue_updated_at BEFORE UPDATE ON public.medicine_catalogue FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_medicine_templates_updated_at BEFORE UPDATE ON public.medicine_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_prescriptions_updated_at BEFORE UPDATE ON public.prescriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_prescription_medicines_updated_at BEFORE UPDATE ON public.prescription_medicines FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Attach code generation triggers
CREATE TRIGGER trg_patients_code BEFORE INSERT ON public.patients FOR EACH ROW EXECUTE FUNCTION public.generate_patient_code();
CREATE TRIGGER trg_appointments_code BEFORE INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.generate_appointment_code();
CREATE TRIGGER trg_consultations_code BEFORE INSERT ON public.consultations FOR EACH ROW EXECUTE FUNCTION public.generate_consultation_code();
CREATE TRIGGER trg_prescriptions_code BEFORE INSERT ON public.prescriptions FOR EACH ROW EXECUTE FUNCTION public.generate_prescription_code();

-- Enforce prescription immutability once finalized or superseded
CREATE OR REPLACE FUNCTION public.enforce_prescription_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Finalized or superseded prescriptions cannot be deleted. Use amendment workflow.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status <> 'draft' THEN
    -- Only allow transitioning finalized -> superseded or updating print metadata / pdf_storage_path
    IF NEW.status = 'superseded' AND OLD.status = 'finalized' THEN
      -- Ensure clinical snapshot fields remain untouched
      IF NEW.diagnosis IS DISTINCT FROM OLD.diagnosis
         OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
         OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
         OR NEW.prescription_code IS DISTINCT FROM OLD.prescription_code THEN
        RAISE EXCEPTION 'Clinical fields of a finalized prescription cannot be altered.';
      END IF;
      RETURN NEW;
    END IF;

    IF NEW.status = OLD.status
       AND NEW.diagnosis IS NOT DISTINCT FROM OLD.diagnosis
       AND NEW.symptoms IS NOT DISTINCT FROM OLD.symptoms
       AND NEW.clinical_notes IS NOT DISTINCT FROM OLD.clinical_notes
       AND NEW.diet_restrictions IS NOT DISTINCT FROM OLD.diet_restrictions
       AND NEW.precautions IS NOT DISTINCT FROM OLD.precautions
       AND NEW.general_advice IS NOT DISTINCT FROM OLD.general_advice
       AND NEW.additional_instructions IS NOT DISTINCT FROM OLD.additional_instructions
       AND NEW.follow_up_date IS NOT DISTINCT FROM OLD.follow_up_date
       AND NEW.patient_id = OLD.patient_id
       AND NEW.doctor_id = OLD.doctor_id
       AND NEW.hospital_snapshot IS NOT DISTINCT FROM OLD.hospital_snapshot
       AND NEW.doctor_snapshot IS NOT DISTINCT FROM OLD.doctor_snapshot
       AND NEW.patient_snapshot IS NOT DISTINCT FROM OLD.patient_snapshot THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Finalized prescriptions are immutable. Create an amendment instead.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prescriptions_immutable
  BEFORE UPDATE OR DELETE ON public.prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_prescription_immutability();

CREATE OR REPLACE FUNCTION public.enforce_prescription_medicines_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  rx_status text;
  target_rx_id uuid;
BEGIN
  target_rx_id := COALESCE(NEW.prescription_id, OLD.prescription_id);
  SELECT status INTO rx_status FROM public.prescriptions WHERE id = target_rx_id;
  IF rx_status IS NOT NULL AND rx_status <> 'draft' THEN
    RAISE EXCEPTION 'Medicines on a finalized or superseded prescription cannot be modified.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_prescription_medicines_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON public.prescription_medicines
  FOR EACH ROW EXECUTE FUNCTION public.enforce_prescription_medicines_immutability();

-- Performance Indexes (50k+ patients, keyset pagination, trigram search, FK indexes)
CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles (role, is_active);
CREATE INDEX IF NOT EXISTS idx_doctors_profile_id ON public.doctors (profile_id);
CREATE INDEX IF NOT EXISTS idx_doctors_dept_active ON public.doctors (department_id, is_active);
CREATE INDEX IF NOT EXISTS idx_staff_profile_id ON public.staff (profile_id);

CREATE INDEX IF NOT EXISTS idx_patients_created_at_id ON public.patients (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_patients_reg_date ON public.patients (registration_date DESC);
CREATE INDEX IF NOT EXISTS idx_patients_mobile ON public.patients (mobile);
CREATE INDEX IF NOT EXISTS idx_patients_name_trgm ON public.patients USING gin (full_name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_code_trgm ON public.patients USING gin (patient_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_mobile_trgm ON public.patients USING gin (mobile extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_active_created ON public.patients (is_active, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_date_status ON public.appointments (appointment_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON public.appointments (doctor_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_patient_date ON public.appointments (patient_id, appointment_date DESC);

CREATE INDEX IF NOT EXISTS idx_consultations_patient_date ON public.consultations (patient_id, consultation_date DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_doctor_date ON public.consultations (doctor_id, consultation_date DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_date_status ON public.consultations (consultation_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_consultations_appointment ON public.consultations (appointment_id);

CREATE INDEX IF NOT EXISTS idx_medicine_catalogue_name_trgm ON public.medicine_catalogue USING gin (medicine_name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_medicine_catalogue_active_name ON public.medicine_catalogue (is_active, medicine_name);

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_date ON public.prescriptions (patient_id, prescription_date DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor_date ON public.prescriptions (doctor_id, prescription_date DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_consultation ON public.prescriptions (consultation_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_date_status ON public.prescriptions (prescription_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_prescriptions_code_trgm ON public.prescriptions USING gin (prescription_code extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_rx_medicines_rx_sort ON public.prescription_medicines (prescription_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_patient_documents_patient ON public.patient_documents (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_id, created_at DESC);
