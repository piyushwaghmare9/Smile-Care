import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CalendarClock,
  ClipboardList,
  FilePlus2,
  FileText,
  History,
  Printer,
  Search,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type { Appointment, Consultation, DashboardStats, Patient, Prescription } from "@/types/database";

export function DashboardPage() {
  const { profile, role } = useAuth();
  const navigate = useNavigate();
  const canViewClinical = role === "doctor" || role === "admin";
  const todayIso = new Date().toISOString().slice(0, 10);

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_dashboard_stats");
      if (error) throw error;
      return data as DashboardStats;
    },
  });

  const { data: recentPatients = [] } = useQuery({
    queryKey: ["dashboard-recent-patients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, patient_code, full_name, mobile, age_years, gender, registration_date")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as Partial<Patient>[];
    },
  });

  const { data: todayAppointments = [] } = useQuery({
    queryKey: ["dashboard-today-appointments", todayIso],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("*, patients(id, patient_code, full_name), doctors(id, full_name)")
        .eq("appointment_date", todayIso)
        .order("appointment_time", { ascending: true })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as Appointment[];
    },
  });

  const { data: recentConsultations = [] } = useQuery({
    queryKey: ["dashboard-recent-consultations"],
    enabled: canViewClinical,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consultations")
        .select("*, patients(id, patient_code, full_name), doctors(id, full_name)")
        .order("consultation_date", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as Consultation[];
    },
  });

  const { data: recentPrescriptions = [] } = useQuery({
    queryKey: ["dashboard-recent-prescriptions"],
    enabled: canViewClinical,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("prescriptions")
        .select("*, patients(id, patient_code, full_name)")
        .order("prescription_date", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as (Prescription & { patients?: Pick<Patient, "id" | "patient_code" | "full_name"> })[];
    },
  });

  const statCards = [
    {
      label: "Total Patients",
      value: stats?.totalPatients ?? 0,
      icon: Users,
      accent: "text-medical-600 bg-medical-50",
    },
    {
      label: "Today's Patients",
      value: stats?.todayPatients ?? 0,
      icon: UserPlus,
      accent: "text-clinicTeal-600 bg-teal-50",
    },
    {
      label: "Total Doctors",
      value: stats?.totalDoctors ?? 0,
      icon: Stethoscope,
      accent: "text-indigo-600 bg-indigo-50",
    },
    {
      label: "Today's Consultations",
      value: stats?.todayConsultations ?? 0,
      icon: Activity,
      accent: "text-sky-600 bg-sky-50",
    },
    {
      label: "Total Prescriptions",
      value: stats?.totalPrescriptions ?? 0,
      icon: FileText,
      accent: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Pending Appointments",
      value: stats?.pendingAppointments ?? 0,
      icon: CalendarClock,
      accent: "text-amber-600 bg-amber-50",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Welcome, {profile?.full_name}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Smile Care Hospital Operations Overview • {formatDisplayDate(new Date(), "EEEE, dd MMMM yyyy")}
          </p>
        </div>

        {/* Quick Actions (All 5 required quick action buttons) */}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => navigate("/patients/new")}>
            <UserPlus className="h-4 w-4" />
            <span>Add New Patient</span>
          </Button>
          <Button variant="outline" onClick={() => navigate("/patients")}>
            <Search className="h-4 w-4" />
            <span>Search Patient</span>
          </Button>
          {canViewClinical && (
            <Button variant="teal" onClick={() => navigate("/prescriptions/new")}>
              <FilePlus2 className="h-4 w-4" />
              <span>Create Prescription</span>
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate("/patients")}>
            <History className="h-4 w-4" />
            <span>View Patient History</span>
          </Button>
          {canViewClinical && (
            <Button variant="outline" onClick={() => navigate("/prescriptions")}>
              <Printer className="h-4 w-4" />
              <span>Print Previous Prescription</span>
            </Button>
          )}
        </div>
      </div>

      {/* Live Supabase KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {statCards.map((c) => (
          <Card key={c.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{c.label}</span>
              <div className={`rounded-lg p-2 ${c.accent}`}>
                <c.icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {c.value.toLocaleString()}
            </p>
          </Card>
        ))}
      </div>

      {/* Dashboard Sections Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recent Patients */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-medical-600" />
              <span>Recent Patients</span>
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => navigate("/patients")}>
              View All
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {recentPatients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No patients registered yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentPatients.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate(`/patients/${p.id}`)}
                    className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-slate-50"
                  >
                    <div>
                      <span className="font-mono font-semibold text-medical-700 mr-2">
                        {p.patient_code}
                      </span>
                      <span className="font-semibold text-slate-900">{p.full_name}</span>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {p.age_years ?? "—"} yrs • {p.gender} • {p.mobile}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatDisplayDate(p.registration_date)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Today's Appointments */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              <span>Today's Appointments</span>
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => navigate("/appointments")}>
              Manage
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {todayAppointments.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">
                No appointments scheduled for today.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayAppointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="flex items-center justify-between px-5 py-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {apt.token_number && (
                          <Badge variant="blue">Token #{apt.token_number}</Badge>
                        )}
                        <span className="font-semibold text-slate-900">
                          {apt.patients?.full_name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {apt.doctors?.full_name} • {apt.appointment_time || "Walk-in"} •{" "}
                        {apt.visit_type}
                      </p>
                    </div>
                    <Badge
                      variant={
                        apt.status === "Completed"
                          ? "green"
                          : apt.status === "Checked-in"
                            ? "teal"
                            : "amber"
                      }
                    >
                      {apt.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Consultations (Doctors & Admins) */}
        {canViewClinical && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-clinicTeal-600" />
                <span>Recent Consultations</span>
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={() => navigate("/consultations")}>
                New Consultation
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentConsultations.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No consultations recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentConsultations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => navigate(`/consultations?consultationId=${c.id}`)}
                      className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-mono font-semibold text-medical-700 mr-2">
                          {c.consultation_code}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {c.patients?.full_name}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {c.diagnosis || c.chief_complaint || "Draft consultation"} •{" "}
                          {c.doctors?.full_name}
                        </p>
                      </div>
                      <Badge variant={c.status === "completed" ? "green" : "amber"}>
                        {c.status}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Recent Prescriptions (Doctors & Admins) */}
        {canViewClinical && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-600" />
                <span>Recent Prescriptions</span>
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={() => navigate("/prescriptions")}>
                View All
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentPrescriptions.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No prescriptions issued yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentPrescriptions.map((rx) => (
                    <button
                      key={rx.id}
                      type="button"
                      onClick={() => navigate(`/prescriptions/${rx.id}`)}
                      className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-mono font-semibold text-medical-700 mr-2">
                          {rx.prescription_code}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {rx.patients?.full_name ?? rx.patient_snapshot?.full_name}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {rx.diagnosis || "No diagnosis"} • {formatDisplayDateTime(rx.prescription_date)}
                        </p>
                      </div>
                      <Badge variant={rx.status === "finalized" ? "green" : "amber"}>
                        {rx.status}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
