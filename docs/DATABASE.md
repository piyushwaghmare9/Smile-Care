# Smile Care — Database & Security Architecture

- **Supabase Project Name**: `Smile Care`
- **Project ID / Ref**: `yrbfqkhplmnvzfwrxqyl`
- **Region**: `ap-south-1` (Mumbai, India)
- **PostgreSQL Version**: `17.12`

---

## Migrations

All schema changes are stored chronologically in `supabase/migrations/`:

1. `20261217000001_extensions_and_helpers.sql`
   - Enables `pg_trgm` in `extensions` schema.
   - Creates `private` schema and sequence-backed code generators:
     - `SC-YYYY-000001` (`patients.patient_code`)
     - `APT-YYYY-000001` (`appointments.appointment_code`)
     - `CON-YYYY-000001` (`consultations.consultation_code`)
     - `RX-YYYY-000001` (`prescriptions.prescription_code`)
2. `20261217000002_core_tables.sql`
   - Normalized relational tables: `departments`, `profiles`, `doctors`, `staff`, `hospital_settings`, `patients`, `appointments`, `consultations`, `medicine_catalogue`, `medicine_templates`, `prescriptions`, `prescription_medicines`, `patient_documents`, `audit_logs`.
   - Immutability triggers on `prescriptions` and `prescription_medicines` preventing silent updates/deletes once finalized.
   - Trigram GIN indexes (`extensions.gin_trgm_ops`) and B-tree composite indexes optimized for 50,000+ patients.
3. `20261217000003_rls_policies_and_storage.sql`
   - Helper functions in `private` schema (`current_user_role()`, `is_active_user()`, `current_doctor_id()`).
   - Row Level Security enabled on all 14 public tables.
   - Private Storage Buckets (`prescription-pdfs`, `medical-documents`, `hospital-assets`) with role-scoped RLS on `storage.objects`.
   - Secure RPCs: `get_dashboard_stats()`, `find_duplicate_patients()`, `amend_prescription()`, `log_prescription_print()`, `get_reports_summary()`.
4. `20261217000004_seed_defaults.sql`
   - Default `hospital_settings` matching the Smile Care Dental Clinic Marathi letterhead, dental departments, and 12 starter dental/medical medicines.
5. `20261217000005_security_and_performance_hardening.sql`
   - Revokes public/anon execution on trigger functions and restricts RPCs to `authenticated`.
   - Eliminates overlapping permissive RLS policies and adds covering indexes on all foreign keys.

---

## Role Access Matrix

| Resource | Admin | Doctor | Staff |
|---|---|---|---|
| `profiles`, `departments`, `audit_logs` | Full management | Read directory | Read directory (no audit logs) |
| `hospital_settings` | Read & Update | Read | Read |
| `patients`, `appointments`, `patient_documents` | Full | Full | Read, Register, Update |
| `consultations` | Full | Read all, Write own | **Denied by RLS** |
| `prescriptions`, `prescription_medicines` | Full (drafts) / Read finalized | Read all, Write own drafts, Amend own | **Denied by RLS** |
| `medicine_catalogue`, `medicine_templates` | Full | Read & Write | Read |

---

## Edge Function: `admin-users`

Deployed at `supabase/functions/admin-users/index.ts` (`verify_jwt: false` with internal `auth.getUser(token)` verification):

- `check_bootstrap_needed`: Returns whether `profiles` has 0 rows.
- `bootstrap_first_admin`: One-time creation of the first administrator (returns `403` once any profile exists).
- `create_user`: Admin-only provisioning of Auth user + `profiles` + `doctors`/`staff` row.
- `set_user_status`: Admin-only account activation/deactivation.
- `update_user_role`: Admin-only role reassignment.
- `reset_password`: Admin-only password reset with `must_change_password` flag.
