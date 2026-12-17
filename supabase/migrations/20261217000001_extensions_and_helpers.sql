-- Smile Care: Extensions, Private Helpers, Sequences, and Trigger Utilities

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Sequence-backed human-readable code generators
CREATE SEQUENCE IF NOT EXISTS private.patient_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS private.appointment_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS private.consultation_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS private.prescription_code_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_patient_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  seq_val bigint;
  yr text;
BEGIN
  IF NEW.patient_code IS NULL OR btrim(NEW.patient_code) = '' THEN
    seq_val := nextval('private.patient_code_seq');
    yr := to_char(COALESCE(NEW.registration_date, current_date), 'YYYY');
    NEW.patient_code := 'SC-' || yr || '-' || lpad(seq_val::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_appointment_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  seq_val bigint;
  yr text;
BEGIN
  IF NEW.appointment_code IS NULL OR btrim(NEW.appointment_code) = '' THEN
    seq_val := nextval('private.appointment_code_seq');
    yr := to_char(COALESCE(NEW.appointment_date, current_date), 'YYYY');
    NEW.appointment_code := 'APT-' || yr || '-' || lpad(seq_val::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_consultation_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  seq_val bigint;
  yr text;
BEGIN
  IF NEW.consultation_code IS NULL OR btrim(NEW.consultation_code) = '' THEN
    seq_val := nextval('private.consultation_code_seq');
    yr := to_char(COALESCE(NEW.consultation_date, now()), 'YYYY');
    NEW.consultation_code := 'CON-' || yr || '-' || lpad(seq_val::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_prescription_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  seq_val bigint;
  yr text;
BEGIN
  IF NEW.prescription_code IS NULL OR btrim(NEW.prescription_code) = '' THEN
    seq_val := nextval('private.prescription_code_seq');
    yr := to_char(COALESCE(NEW.prescription_date, now()), 'YYYY');
    NEW.prescription_code := 'RX-' || yr || '-' || lpad(seq_val::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;
