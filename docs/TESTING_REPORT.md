# Smile Care — Testing & Verification Report

**Test Date**: December 17, 2026  
**Environment**: Windows 10/11 x64, Node.js `v24.15.0`, Electron `v34.2.0`, Supabase Cloud (`yrbfqkhplmnvzfwrxqyl`, `ap-south-1`, PostgreSQL `17.12`)

---

## 1. Build, TypeScript & Lint Checks

| Check | Command | Result |
|---|---|---|
| TypeScript (`src/` + `electron/`) | `npm run build` (`tsc -p tsconfig.json` + `tsc -p tsconfig.electron.json`) | Passed (0 errors) |
| Production Bundle (`Vite`) | `vite build` | Passed (`dist/` built cleanly with bundled Inter & Noto Sans Devanagari fonts) |
| ESLint | `npm run lint` | Passed (0 errors, 0 warnings) |
| Client Bundle Secret Audit | Scanned `dist/assets/*.js` for `sb_secret_` / `service_role` | Passed (0 matches) |
| Windows Installer Packaging | `electron-builder --win --x64` | Passed (`release/SmileCare-Setup-1.0.0.exe` generated) |

---

## 2. Database, Authentication, RLS & Clinical Workflow Tests

Executed against live Supabase project `yrbfqkhplmnvzfwrxqyl` (all synthetic test records cleaned up after verification):

| Workflow | Verification | Result |
|---|---|---|
| First-Time Setup & Bootstrap | `check_bootstrap_needed` returns `true` on empty DB; `bootstrap_first_admin` creates Admin; subsequent bootstrap attempts rejected (`403`) | Passed |
| Role Provisioning (Edge Function) | Admin provisions Doctor (`MH-TEST-001`) and Staff via `admin-users`; Staff blocked from calling `create_user` (`401`/`403`) | Passed |
| Privilege Escalation Protection | Staff attempting to `UPDATE profiles SET role = 'admin'` blocked by `guard_profile_privilege_escalation()` trigger | Passed |
| Account Deactivation | Admin deactivates Staff via `set_user_status`; deactivated user immediately receives `0` rows from RLS-protected tables | Passed |
| Patient Registration & Duplicate Check | Auto-generated `SC-2026-000001` via sequence trigger; `find_duplicate_patients` RPC detected matching mobile/name; patient edit succeeded | Passed |
| Consultation & RLS Separation | Doctor created draft consultation (`CON-2026-000001`), saved vitals & completed; Staff RLS query on `consultations` returned `0` rows | Passed |
| Prescription Lifecycle & Immutability | Doctor created `RX-2026-000001` draft with multiple normalized `prescription_medicines`, finalized with `doctor_approved = true`; attempted diagnosis modification rejected by `enforce_prescription_immutability()` trigger | Passed |
| Print Logging & Amendment | `log_prescription_print()` incremented `print_count` and wrote `audit_logs`; `amend_prescription()` marked old Rx `superseded` and created linked draft copy | Passed |
| Dashboard & Reports RPCs | `get_dashboard_stats()` and `get_reports_summary()` returned live database aggregates | Passed |

---

## 3. 50,000-Patient Scale Performance Benchmark

Inserted **50,000 synthetic patient records** (`50,001` total during benchmark) into `public.patients`, ran `ANALYZE public.patients`, and measured `EXPLAIN (ANALYZE, BUFFERS)` + REST API search:

| Query | Index Used | Measured Timing |
|---|---|---|
| Trigram Name Search (`full_name ILIKE '%Synthetic 48500%'`) | `Bitmap Index Scan` on `idx_patients_name_trgm` (`GIN`) | `4.781 ms` Postgres execution |
| Exact Patient ID Lookup (`patient_code = 'SC-2026-149876'`) | `Index Scan` on `patients_patient_code_key` | `0.129 ms` Postgres execution |
| Paginated Directory (`ORDER BY created_at DESC, id DESC LIMIT 25`) | `Index Scan` on `idx_patients_created_at_id` | `0.092 ms` Postgres execution |
| Authenticated REST API `or(full_name, patient_code, mobile)` search across 50,001 rows | Combined GIN + RLS over HTTPS (`ap-south-1`) | `554 ms` end-to-end |

*(All 50,000 synthetic benchmark rows were removed and sequences reset to `1` after testing.)*

---

## 4. Electron Desktop, Printers & A4 Prescription PDF Verification

- Launched Electron `v34.2.0` loading `dist/index.html` with `dist-electron/preload.js` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
- Confirmed `window.smileCareAPI` bridge exposed cleanly.
- Enumerated Windows printers via `webContents.getPrintersAsync()` (`OneNote (Desktop)`, `OneNote (Desktop) - Protected`, `Microsoft Print to PDF`).
- Rendered A4 Prescription HTML with bundled Noto Sans Devanagari fonts and clinic dental collage via `webContents.printToPDF({ pageSize: 'A4', printBackground: true })` → generated valid `%PDF-1.4` (`176,102` bytes) and visually verified layout alignment against `Prescription Copy.jpeg`.
