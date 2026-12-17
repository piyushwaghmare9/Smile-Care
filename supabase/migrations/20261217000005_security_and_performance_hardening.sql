-- Smile Care: Security & Performance Advisor Hardening

-- 1. Restrict trigger functions & RPC execution privileges
REVOKE ALL ON FUNCTION public.generate_patient_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_appointment_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_consultation_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_prescription_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_prescription_immutability() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_prescription_medicines_immutability() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.get_reports_summary(date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_reports_summary(date, date, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.find_duplicate_patients(text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_duplicate_patients(text, text, date) TO authenticated;

REVOKE ALL ON FUNCTION public.amend_prescription(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.amend_prescription(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.log_prescription_print(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_prescription_print(uuid) TO authenticated;

-- 2. Eliminate multiple permissive policies by separating SELECT from INSERT/UPDATE/DELETE and merging UPDATE policies

-- departments
DROP POLICY IF EXISTS "Admins manage departments" ON public.departments;
CREATE POLICY "Admins insert departments" ON public.departments FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins update departments" ON public.departments FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins delete departments" ON public.departments FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- profiles (single UPDATE policy)
DROP POLICY IF EXISTS "Admins update any profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile basic fields" ON public.profiles;
CREATE POLICY "Admins or self update profile" ON public.profiles FOR UPDATE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT auth.uid()) = id AND (SELECT private.is_active_user()))
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT auth.uid()) = id AND (SELECT private.is_active_user()))
  );

-- doctors (separate INSERT/UPDATE/DELETE, single UPDATE)
DROP POLICY IF EXISTS "Admins manage doctors" ON public.doctors;
DROP POLICY IF EXISTS "Doctors update own profile details" ON public.doctors;
CREATE POLICY "Admins insert doctors" ON public.doctors FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins or self update doctors" ON public.doctors FOR UPDATE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR (profile_id = (SELECT auth.uid()) AND (SELECT private.current_user_role()) = 'doctor')
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (profile_id = (SELECT auth.uid()) AND (SELECT private.current_user_role()) = 'doctor')
  );
CREATE POLICY "Admins delete doctors" ON public.doctors FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- staff
DROP POLICY IF EXISTS "Admins manage staff" ON public.staff;
CREATE POLICY "Admins insert staff" ON public.staff FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins update staff" ON public.staff FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins delete staff" ON public.staff FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- hospital_settings
DROP POLICY IF EXISTS "Admins update hospital settings" ON public.hospital_settings;
CREATE POLICY "Admins insert hospital settings" ON public.hospital_settings FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins modify hospital settings" ON public.hospital_settings FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "Admins delete hospital settings" ON public.hospital_settings FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- medicine_catalogue
DROP POLICY IF EXISTS "Doctors and admins manage medicine catalogue" ON public.medicine_catalogue;
CREATE POLICY "Doctors and admins insert medicine catalogue" ON public.medicine_catalogue FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor'));
CREATE POLICY "Doctors and admins update medicine catalogue" ON public.medicine_catalogue FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor'));
CREATE POLICY "Doctors and admins delete medicine catalogue" ON public.medicine_catalogue FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

-- medicine_templates
DROP POLICY IF EXISTS "Doctors and admins manage medicine templates" ON public.medicine_templates;
CREATE POLICY "Doctors and admins insert medicine templates" ON public.medicine_templates FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT private.current_user_role()) = 'doctor' AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id())))
  );
CREATE POLICY "Doctors and admins update medicine templates" ON public.medicine_templates FOR UPDATE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT private.current_user_role()) = 'doctor' AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id())))
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT private.current_user_role()) = 'doctor' AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id())))
  );
CREATE POLICY "Doctors and admins delete medicine templates" ON public.medicine_templates FOR DELETE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR ((SELECT private.current_user_role()) = 'doctor' AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id())))
  );

-- prescription_medicines
DROP POLICY IF EXISTS "Doctors and admins manage draft prescription medicines" ON public.prescription_medicines;
CREATE POLICY "Doctors and admins insert draft prescription medicines" ON public.prescription_medicines FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id AND rx.status = 'draft'
        AND ((SELECT private.current_user_role()) = 'admin' OR ((SELECT private.current_user_role()) = 'doctor' AND rx.doctor_id = (SELECT private.current_doctor_id())))
    )
  );
CREATE POLICY "Doctors and admins update draft prescription medicines" ON public.prescription_medicines FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id AND rx.status = 'draft'
        AND ((SELECT private.current_user_role()) = 'admin' OR ((SELECT private.current_user_role()) = 'doctor' AND rx.doctor_id = (SELECT private.current_doctor_id())))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id AND rx.status = 'draft'
        AND ((SELECT private.current_user_role()) = 'admin' OR ((SELECT private.current_user_role()) = 'doctor' AND rx.doctor_id = (SELECT private.current_doctor_id())))
    )
  );
CREATE POLICY "Doctors and admins delete draft prescription medicines" ON public.prescription_medicines FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id AND rx.status = 'draft'
        AND ((SELECT private.current_user_role()) = 'admin' OR ((SELECT private.current_user_role()) = 'doctor' AND rx.doctor_id = (SELECT private.current_doctor_id())))
    )
  );

-- 3. Covering indexes for all foreign keys
CREATE INDEX IF NOT EXISTS idx_appointments_created_by ON public.appointments (created_by);
CREATE INDEX IF NOT EXISTS idx_consultations_created_by ON public.consultations (created_by);
CREATE INDEX IF NOT EXISTS idx_hospital_settings_updated_by ON public.hospital_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_medicine_catalogue_created_by ON public.medicine_catalogue (created_by);
CREATE INDEX IF NOT EXISTS idx_medicine_templates_doctor_id ON public.medicine_templates (doctor_id);
CREATE INDEX IF NOT EXISTS idx_patient_documents_consultation_id ON public.patient_documents (consultation_id);
CREATE INDEX IF NOT EXISTS idx_patient_documents_uploaded_by ON public.patient_documents (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_patients_created_by ON public.patients (created_by);
CREATE INDEX IF NOT EXISTS idx_rx_medicines_catalogue_id ON public.prescription_medicines (medicine_catalogue_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_created_by ON public.prescriptions (created_by);
CREATE INDEX IF NOT EXISTS idx_prescriptions_finalized_by ON public.prescriptions (finalized_by);
CREATE INDEX IF NOT EXISTS idx_prescriptions_parent_id ON public.prescriptions (parent_prescription_id);
CREATE INDEX IF NOT EXISTS idx_staff_department_id ON public.staff (department_id);
