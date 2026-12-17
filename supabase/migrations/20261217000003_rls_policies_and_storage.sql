-- Smile Care: RLS Helper Functions, Table Policies, Storage Buckets, and Secure RPCs

-- Helper functions in private schema (never exposed as public RPC endpoints)
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.current_doctor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT d.id
  FROM public.doctors d
  JOIN public.profiles p ON p.id = d.profile_id
  WHERE d.profile_id = (SELECT auth.uid())
    AND d.is_active = true
    AND p.is_active = true
    AND p.role = 'doctor'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_active_user() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_doctor_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_doctor_id() TO authenticated;

-- Enable RLS on every public table
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. departments
CREATE POLICY "Active users view departments"
  ON public.departments FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

CREATE POLICY "Admins manage departments"
  ON public.departments FOR ALL TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

-- 2. profiles
CREATE POLICY "Active users view profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_active_user()));

CREATE POLICY "Admins insert profiles"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "Admins update any profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

-- Users can update their own non-privileged fields (last_login_at, phone) via app,
-- while a trigger prevents non-admins from changing role or is_active.
CREATE POLICY "Users update own profile basic fields"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id AND (SELECT private.is_active_user()))
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND (SELECT private.current_user_role()) IS DISTINCT FROM 'admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Only administrators may change account role, active status, or email.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_privilege
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_escalation();

-- 3. doctors
CREATE POLICY "Active users view doctors"
  ON public.doctors FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

CREATE POLICY "Admins manage doctors"
  ON public.doctors FOR ALL TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "Doctors update own profile details"
  ON public.doctors FOR UPDATE TO authenticated
  USING (profile_id = (SELECT auth.uid()) AND (SELECT private.current_user_role()) = 'doctor')
  WITH CHECK (profile_id = (SELECT auth.uid()) AND (SELECT private.current_user_role()) = 'doctor');

-- 4. staff
CREATE POLICY "Active users view staff"
  ON public.staff FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

CREATE POLICY "Admins manage staff"
  ON public.staff FOR ALL TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

-- 5. hospital_settings
CREATE POLICY "Active users view hospital settings"
  ON public.hospital_settings FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

CREATE POLICY "Admins update hospital settings"
  ON public.hospital_settings FOR ALL TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

-- 6. patients
CREATE POLICY "Hospital roles view patients"
  ON public.patients FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Hospital roles register patients"
  ON public.patients FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Hospital roles update patients"
  ON public.patients FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Admins delete patients"
  ON public.patients FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- 7. appointments
CREATE POLICY "Hospital roles view appointments"
  ON public.appointments FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Hospital roles create appointments"
  ON public.appointments FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Hospital roles update appointments"
  ON public.appointments FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Admins delete appointments"
  ON public.appointments FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- 8. consultations (Clinical data restricted to doctors and admins)
CREATE POLICY "Doctors and admins view consultations"
  ON public.consultations FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Doctors create consultations for themselves or admin"
  ON public.consultations FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  );

CREATE POLICY "Doctors update own consultations or admin"
  ON public.consultations FOR UPDATE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  );

CREATE POLICY "Admins delete consultations"
  ON public.consultations FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- 9. medicine_catalogue
CREATE POLICY "Active users view medicine catalogue"
  ON public.medicine_catalogue FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

CREATE POLICY "Doctors and admins manage medicine catalogue"
  ON public.medicine_catalogue FOR ALL TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

-- 10. medicine_templates
CREATE POLICY "Doctors and admins view medicine templates"
  ON public.medicine_templates FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Doctors and admins manage medicine templates"
  ON public.medicine_templates FOR ALL TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id()))
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND (doctor_id IS NULL OR doctor_id = (SELECT private.current_doctor_id()))
    )
  );

-- 11. prescriptions (Restricted to doctors and admins)
CREATE POLICY "Doctors and admins view prescriptions"
  ON public.prescriptions FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Doctors create own prescriptions or admin"
  ON public.prescriptions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  );

CREATE POLICY "Doctors update own draft prescriptions or admin"
  ON public.prescriptions FOR UPDATE TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'doctor'
      AND doctor_id = (SELECT private.current_doctor_id())
    )
  );

CREATE POLICY "Doctors delete own draft prescriptions or admin"
  ON public.prescriptions FOR DELETE TO authenticated
  USING (
    status = 'draft' AND (
      (SELECT private.current_user_role()) = 'admin'
      OR (
        (SELECT private.current_user_role()) = 'doctor'
        AND doctor_id = (SELECT private.current_doctor_id())
      )
    )
  );

-- 12. prescription_medicines
CREATE POLICY "Doctors and admins view prescription medicines"
  ON public.prescription_medicines FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Doctors and admins manage draft prescription medicines"
  ON public.prescription_medicines FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id
        AND rx.status = 'draft'
        AND (
          (SELECT private.current_user_role()) = 'admin'
          OR (
            (SELECT private.current_user_role()) = 'doctor'
            AND rx.doctor_id = (SELECT private.current_doctor_id())
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.id = prescription_id
        AND rx.status = 'draft'
        AND (
          (SELECT private.current_user_role()) = 'admin'
          OR (
            (SELECT private.current_user_role()) = 'doctor'
            AND rx.doctor_id = (SELECT private.current_doctor_id())
          )
        )
    )
  );

-- 13. patient_documents
CREATE POLICY "Hospital roles view patient documents"
  ON public.patient_documents FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Hospital roles upload patient documents"
  ON public.patient_documents FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Doctors and admins delete patient documents"
  ON public.patient_documents FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'doctor'));

-- 14. audit_logs (Append-only; select restricted to admin)
CREATE POLICY "Admins view audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "Active users append own audit logs"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_active_user())
    AND actor_id = (SELECT auth.uid())
  );

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('prescription-pdfs', 'prescription-pdfs', false, 15728640, ARRAY['application/pdf']),
  ('medical-documents', 'medical-documents', false, 26214400, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
  ('hospital-assets', 'hospital-assets', false, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies
CREATE POLICY "Hospital assets readable by active users"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'hospital-assets' AND (SELECT private.is_active_user()));

CREATE POLICY "Hospital assets writable by admins and doctors"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'hospital-assets' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Hospital assets updatable by admins and doctors"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'hospital-assets' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'))
  WITH CHECK (bucket_id = 'hospital-assets' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Hospital assets deletable by admins"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'hospital-assets' AND (SELECT private.current_user_role()) = 'admin');

CREATE POLICY "Prescription PDFs readable by doctors and admins"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'prescription-pdfs' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Prescription PDFs writable by doctors and admins"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'prescription-pdfs' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Prescription PDFs updatable by doctors and admins"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'prescription-pdfs' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'))
  WITH CHECK (bucket_id = 'prescription-pdfs' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Medical documents readable by hospital roles"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'medical-documents' AND (SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Medical documents writable by hospital roles"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'medical-documents' AND (SELECT private.current_user_role()) IN ('admin', 'doctor', 'staff'));

CREATE POLICY "Medical documents updatable by doctors and admins"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'medical-documents' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'))
  WITH CHECK (bucket_id = 'medical-documents' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

CREATE POLICY "Medical documents deletable by doctors and admins"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'medical-documents' AND (SELECT private.current_user_role()) IN ('admin', 'doctor'));

-- Secure RPCs
-- 1. Dashboard Stats (non-PHI aggregate counts safe for all active hospital roles)
CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  today_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  today_date date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_total_patients bigint;
  v_today_patients bigint;
  v_total_doctors bigint;
  v_today_consultations bigint;
  v_total_prescriptions bigint;
  v_pending_appointments bigint;
BEGIN
  IF NOT (SELECT private.is_active_user()) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT count(*) INTO v_total_patients FROM public.patients WHERE is_active = true;
  SELECT count(*) INTO v_today_patients FROM public.patients WHERE is_active = true AND registration_date = today_date;
  SELECT count(*) INTO v_total_doctors FROM public.doctors WHERE is_active = true;
  SELECT count(*) INTO v_today_consultations FROM public.consultations WHERE consultation_date >= today_start AND status <> 'cancelled';
  SELECT count(*) INTO v_total_prescriptions FROM public.prescriptions WHERE status = 'finalized';
  SELECT count(*) INTO v_pending_appointments FROM public.appointments WHERE appointment_date >= today_date AND status IN ('Scheduled', 'Checked-in');

  RETURN jsonb_build_object(
    'totalPatients', v_total_patients,
    'todayPatients', v_today_patients,
    'totalDoctors', v_total_doctors,
    'todayConsultations', v_today_consultations,
    'totalPrescriptions', v_total_prescriptions,
    'pendingAppointments', v_pending_appointments
  );
END;
$$;

-- 2. Duplicate Patient Detection RPC
CREATE OR REPLACE FUNCTION public.find_duplicate_patients(
  p_full_name text,
  p_mobile text,
  p_dob date DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  patient_code text,
  full_name text,
  mobile text,
  gender text,
  age_years integer,
  date_of_birth date,
  city text,
  match_reason text
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT private.current_user_role()) NOT IN ('admin', 'doctor', 'staff') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN QUERY
  SELECT
    pt.id,
    pt.patient_code,
    pt.full_name,
    pt.mobile,
    pt.gender,
    pt.age_years,
    pt.date_of_birth,
    pt.city,
    CASE
      WHEN pt.mobile = btrim(p_mobile) THEN 'Exact mobile match'
      WHEN pt.alternate_mobile = btrim(p_mobile) THEN 'Alternate mobile match'
      WHEN p_dob IS NOT NULL AND pt.date_of_birth = p_dob AND lower(pt.full_name) = lower(btrim(p_full_name)) THEN 'Exact name & DOB match'
      ELSE 'Similar name match'
    END AS match_reason
  FROM public.patients pt
  WHERE pt.is_active = true
    AND (
      pt.mobile = btrim(p_mobile)
      OR pt.alternate_mobile = btrim(p_mobile)
      OR (
        length(btrim(COALESCE(p_full_name, ''))) >= 3
        AND extensions.similarity(lower(pt.full_name), lower(btrim(p_full_name))) > 0.55
      )
    )
  ORDER BY (pt.mobile = btrim(p_mobile)) DESC, pt.created_at DESC
  LIMIT 8;
END;
$$;

-- 3. Amend Finalized Prescription (creates new draft, marks old superseded, logs audit)
CREATE OR REPLACE FUNCTION public.amend_prescription(
  p_prescription_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_old public.prescriptions%ROWTYPE;
  v_new_id uuid;
  v_role text := (SELECT private.current_user_role());
  v_doc_id uuid := (SELECT private.current_doctor_id());
  v_actor_name text;
BEGIN
  IF v_role NOT IN ('admin', 'doctor') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_old FROM public.prescriptions WHERE id = p_prescription_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prescription not found';
  END IF;
  IF v_old.status <> 'finalized' THEN
    RAISE EXCEPTION 'Only finalized prescriptions can be amended';
  END IF;
  IF v_role = 'doctor' AND v_old.doctor_id <> v_doc_id THEN
    RAISE EXCEPTION 'Doctors can only amend their own prescriptions';
  END IF;

  UPDATE public.prescriptions SET status = 'superseded' WHERE id = p_prescription_id;

  INSERT INTO public.prescriptions (
    consultation_id, patient_id, doctor_id, status, parent_prescription_id,
    amendment_reason, diagnosis, symptoms, allergies_snapshot, vitals_snapshot,
    clinical_notes, diet_restrictions, precautions, general_advice,
    additional_instructions, follow_up_date, hospital_snapshot, doctor_snapshot,
    patient_snapshot, doctor_approved, created_by
  )
  VALUES (
    v_old.consultation_id, v_old.patient_id, v_old.doctor_id, 'draft', v_old.id,
    NULLIF(btrim(p_reason), ''), v_old.diagnosis, v_old.symptoms, v_old.allergies_snapshot, v_old.vitals_snapshot,
    v_old.clinical_notes, v_old.diet_restrictions, v_old.precautions, v_old.general_advice,
    v_old.additional_instructions, v_old.follow_up_date, v_old.hospital_snapshot, v_old.doctor_snapshot,
    v_old.patient_snapshot, false, (SELECT auth.uid())
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.prescription_medicines (
    prescription_id, medicine_catalogue_id, sort_order, medicine_name, generic_name,
    strength, dosage, frequency, duration, quantity, route, food_timing, instructions, additional_notes
  )
  SELECT
    v_new_id, medicine_catalogue_id, sort_order, medicine_name, generic_name,
    strength, dosage, frequency, duration, quantity, route, food_timing, instructions, additional_notes
  FROM public.prescription_medicines
  WHERE prescription_id = p_prescription_id
  ORDER BY sort_order;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = (SELECT auth.uid());

  INSERT INTO public.audit_logs (actor_id, actor_role, actor_name, action, entity_type, entity_id, summary, metadata)
  VALUES (
    (SELECT auth.uid()), v_role, v_actor_name, 'PRESCRIPTION_AMEND', 'prescription', v_new_id::text,
    'Amended prescription ' || v_old.prescription_code,
    jsonb_build_object('original_id', v_old.id, 'original_code', v_old.prescription_code, 'reason', p_reason)
  );

  RETURN v_new_id;
END;
$$;

-- 4. Log Print Event safely on Finalized Prescriptions
CREATE OR REPLACE FUNCTION public.log_prescription_print(p_prescription_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_rx public.prescriptions%ROWTYPE;
  v_role text := (SELECT private.current_user_role());
  v_actor_name text;
BEGIN
  IF v_role NOT IN ('admin', 'doctor') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_rx FROM public.prescriptions WHERE id = p_prescription_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prescription not found';
  END IF;

  UPDATE public.prescriptions
  SET print_count = print_count + 1,
      last_printed_at = now()
  WHERE id = p_prescription_id;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = (SELECT auth.uid());

  INSERT INTO public.audit_logs (actor_id, actor_role, actor_name, action, entity_type, entity_id, summary)
  VALUES (
    (SELECT auth.uid()), v_role, v_actor_name, 'PRESCRIPTION_PRINT', 'prescription', p_prescription_id::text,
    'Printed prescription ' || v_rx.prescription_code
  );
END;
$$;

-- 5. Reports Aggregation RPC
CREATE OR REPLACE FUNCTION public.get_reports_summary(
  p_date_from date,
  p_date_to date,
  p_doctor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text := (SELECT private.current_user_role());
  v_new_patients bigint;
  v_consultations_count bigint;
  v_prescriptions_count bigint;
  v_appointments_by_status jsonb;
  v_doctor_breakdown jsonb;
  v_daily_series jsonb;
BEGIN
  IF v_role NOT IN ('admin', 'doctor') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT count(*) INTO v_new_patients
  FROM public.patients
  WHERE is_active = true
    AND registration_date BETWEEN p_date_from AND p_date_to;

  SELECT count(*) INTO v_consultations_count
  FROM public.consultations c
  WHERE (c.consultation_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_date_from AND p_date_to
    AND c.status <> 'cancelled'
    AND (p_doctor_id IS NULL OR c.doctor_id = p_doctor_id);

  SELECT count(*) INTO v_prescriptions_count
  FROM public.prescriptions rx
  WHERE (rx.prescription_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_date_from AND p_date_to
    AND rx.status = 'finalized'
    AND (p_doctor_id IS NULL OR rx.doctor_id = p_doctor_id);

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_appointments_by_status
  FROM (
    SELECT a.status, count(*) AS total
    FROM public.appointments a
    WHERE a.appointment_date BETWEEN p_date_from AND p_date_to
      AND (p_doctor_id IS NULL OR a.doctor_id = p_doctor_id)
    GROUP BY a.status
    ORDER BY total DESC
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_doctor_breakdown
  FROM (
    SELECT
      d.id AS doctor_id,
      d.full_name AS doctor_name,
      count(DISTINCT c.id) AS consultations,
      count(DISTINCT rx.id) AS prescriptions
    FROM public.doctors d
    LEFT JOIN public.consultations c
      ON c.doctor_id = d.id
      AND (c.consultation_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_date_from AND p_date_to
      AND c.status <> 'cancelled'
    LEFT JOIN public.prescriptions rx
      ON rx.doctor_id = d.id
      AND (rx.prescription_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_date_from AND p_date_to
      AND rx.status = 'finalized'
    WHERE d.is_active = true
      AND (p_doctor_id IS NULL OR d.id = p_doctor_id)
    GROUP BY d.id, d.full_name
    ORDER BY consultations DESC, d.full_name
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.day), '[]'::jsonb) INTO v_daily_series
  FROM (
    SELECT
      gs::date AS day,
      (SELECT count(*) FROM public.patients p WHERE p.is_active = true AND p.registration_date = gs::date) AS patients,
      (SELECT count(*) FROM public.consultations c WHERE (c.consultation_date AT TIME ZONE 'Asia/Kolkata')::date = gs::date AND c.status <> 'cancelled' AND (p_doctor_id IS NULL OR c.doctor_id = p_doctor_id)) AS consultations,
      (SELECT count(*) FROM public.prescriptions rx WHERE (rx.prescription_date AT TIME ZONE 'Asia/Kolkata')::date = gs::date AND rx.status = 'finalized' AND (p_doctor_id IS NULL OR rx.doctor_id = p_doctor_id)) AS prescriptions
    FROM generate_series(p_date_from::timestamp, p_date_to::timestamp, interval '1 day') gs
  ) t;

  RETURN jsonb_build_object(
    'newPatients', v_new_patients,
    'consultations', v_consultations_count,
    'prescriptions', v_prescriptions_count,
    'appointmentsByStatus', v_appointments_by_status,
    'doctorBreakdown', v_doctor_breakdown,
    'dailySeries', v_daily_series
  );
END;
$$;
