# Smile Care — Hospital Prescription & Patient Management Desktop Application

**Smile Care** is a Windows desktop application built with **Electron, React, TypeScript, Vite, Tailwind CSS, and Supabase** for managing hospital patients, consultations, appointments, medicine catalogues, and print-ready A4 prescriptions.

---

## Features

- **Native Windows Desktop Application**: Electron shell with splash screen, single-instance lock, context isolation, restricted IPC preload bridge, native Windows printer selection, and A4 PDF generation.
- **Role-Based Access Control (Supabase Auth + Postgres RLS)**:
  - **Administrator**: Provision Doctor & Staff accounts via Edge Function, activate/deactivate users, reset passwords, manage departments, customize hospital branding & prescription letterhead, view immutable audit logs.
  - **Doctor**: Patient search & history, structured consultations (vitals, symptoms, diagnosis, draft/resume), medicine catalogue & reusable templates, live A4 prescription preview matching the hospital's reference Marathi letterhead, doctor approval gate, direct Windows printing, PDF export & cloud archive, and prescription amendment trail.
  - **Hospital Staff**: Patient registration (`SC-YYYY-000001`), duplicate patient detection, permitted demographic updates, appointment scheduling & token queue, and medical document uploads.
- **Large-Dataset Ready (50,000+ Patients)**: Trigram GIN indexes (`pg_trgm`) on patient name, patient code, and mobile number, plus server-side pagination and indexed reporting RPCs.
- **Clinical Safety & Immutability**: Finalized prescriptions are database-locked against silent edits or deletion; corrections require creating a linked amendment draft with an audit reason.

---

## Project Structure

```text
├── electron/
│   ├── main.ts                 # Electron main process, splash screen, native print & PDF IPC
│   └── preload.ts                # Restricted contextBridge API (window.smileCareAPI)
├── public/assets/                # Bundled clinic collage & app icons
├── build/                        # Windows installer icon (icon.ico)
├── src/
│   ├── components/
│   │   ├── layout/AppShell.tsx   # Role-filtered sidebar, search bar, Supabase health indicator
│   │   ├── prescription/
│   │   │   └── PrescriptionDocument.tsx  # Live A4 prescription matching reference letterhead
│   │   └── ui/                   # Reusable UI primitives
│   ├── contexts/AuthContext.tsx  # Auth session, role resolution, inactivity timeout, offline monitor
│   ├── hooks/                    # Hospital settings & query hooks
│   ├── lib/                      # Supabase client, audit helper, print HTML builder, utilities
│   ├── pages/                    # Application screens (Dashboard, Patients, Consultations, Rx, Admin...)
│   └── types/                    # TypeScript database & Electron API types
├── supabase/
│   ├── migrations/               # Reproducible PostgreSQL schema, RLS, storage, and seed SQL
│   └── functions/admin-users/    # Edge Function for privileged admin user provisioning
└── docs/                         # Database, progress, and testing documentation
```

---

## Environment Configuration

1. Copy `.env.example` to `.env`:
   ```env
   VITE_SUPABASE_URL=https://yrbfqkhplmnvzfwrxqyl.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
2. **Security Rule**:
   - Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are placed in `.env` for the desktop client.
   - **Never** add `SUPABASE_SECRET_KEY` or `service_role` keys to `.env` or any `VITE_` variable. Privileged admin user creation runs inside the deployed Supabase Edge Function `admin-users`, which reads `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY` exclusively on Supabase's server runtime.
   - `.env` is listed in `.gitignore` and must never be committed.

---

## Running in Development

```bash
npm install
npm run dev
```

This starts the Vite dev server on `http://127.0.0.1:5173`, compiles the Electron TypeScript files, and launches the Smile Care desktop window.

---

## Building the Windows `.exe` Installer

```bash
npm run dist:win
```

The NSIS Windows installer (`SmileCare-Setup-1.0.0.exe`) is generated inside the `release/` folder.

---

## First-Time Hospital Setup

1. Launch the Smile Care desktop application.
2. When no user accounts exist in the database, the login screen automatically displays **Initial Hospital Setup**.
3. Create the primary **Administrator** account. (Once created, this one-time setup locks permanently.)
4. Sign in as Administrator and open **Staff Management** to create Doctor and Staff accounts, or open **Settings** to customize hospital branding, Marathi/English letterhead fields, and the default Windows printer.
