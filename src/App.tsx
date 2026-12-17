import * as React from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ToastProvider } from "@/components/ui/Toast";
import { AppShell } from "@/components/layout/AppShell";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { PatientsPage } from "@/pages/PatientsPage";
import { AddEditPatientPage } from "@/pages/AddEditPatientPage";
import { PatientProfilePage } from "@/pages/PatientProfilePage";
import { ConsultationsPage } from "@/pages/ConsultationsPage";
import { PrescriptionsPage } from "@/pages/PrescriptionsPage";
import { PrescriptionEditorPage } from "@/pages/PrescriptionEditorPage";
import { AppointmentsPage } from "@/pages/AppointmentsPage";
import { MedicineCataloguePage } from "@/pages/MedicineCataloguePage";
import { DoctorsPage } from "@/pages/DoctorsPage";
import { StaffManagementPage } from "@/pages/StaffManagementPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import type { UserRole } from "@/types/database";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30 * 1000,
    },
  },
});

function RoleGuard({
  allowed,
  children,
}: {
  allowed: UserRole[];
  children: React.ReactNode;
}) {
  const { role } = useAuth();
  if (!role || !allowed.includes(role)) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <h2 className="text-base font-bold text-rose-900">Access Restricted</h2>
        <p className="mt-1 text-xs text-rose-700">
          Your current role ({role ?? "guest"}) is not authorized to open this screen.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Loading Smile Care Desktop...
      </div>
    );
  }

  if (!session || !profile) {
    return <LoginPage />;
  }

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/patients" element={<PatientsPage />} />
          <Route path="/patients/new" element={<AddEditPatientPage />} />
          <Route path="/patients/:id" element={<PatientProfilePage />} />
          <Route path="/patients/:id/edit" element={<AddEditPatientPage />} />

          <Route
            path="/consultations"
            element={
              <RoleGuard allowed={["admin", "doctor"]}>
                <ConsultationsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/prescriptions"
            element={
              <RoleGuard allowed={["admin", "doctor"]}>
                <PrescriptionsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/prescriptions/new"
            element={
              <RoleGuard allowed={["admin", "doctor"]}>
                <PrescriptionEditorPage />
              </RoleGuard>
            }
          />
          <Route
            path="/prescriptions/:id"
            element={
              <RoleGuard allowed={["admin", "doctor"]}>
                <PrescriptionEditorPage />
              </RoleGuard>
            }
          />

          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/medicines" element={<MedicineCataloguePage />} />
          <Route path="/doctors" element={<DoctorsPage />} />

          <Route
            path="/staff"
            element={
              <RoleGuard allowed={["admin"]}>
                <StaffManagementPage />
              </RoleGuard>
            }
          />
          <Route
            path="/reports"
            element={
              <RoleGuard allowed={["admin", "doctor"]}>
                <ReportsPage />
              </RoleGuard>
            }
          />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
