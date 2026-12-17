import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ClipboardPlus, Plus, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatDisplayDate, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { Appointment, AppointmentStatus, Doctor, Patient } from "@/types/database";

const STATUS_OPTIONS: AppointmentStatus[] = [
  "Scheduled",
  "Checked-in",
  "In Consultation",
  "Completed",
  "Cancelled",
  "No-show",
];

export function AppointmentsPage() {
  const { role, profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [filterDate, setFilterDate] = React.useState(todayIso);
  const [modalOpen, setModalOpen] = React.useState(Boolean(searchParams.get("patientId")));

  const [patientSearch, setPatientSearch] = React.useState("");
  const [selectedPatient, setSelectedPatient] = React.useState<Patient | null>(null);
  const [doctorId, setDoctorId] = React.useState("");
  const [aptDate, setAptDate] = React.useState(todayIso);
  const [aptTime, setAptTime] = React.useState("10:30");
  const [visitType, setVisitType] = React.useState<Appointment["visit_type"]>("Consultation");
  const [reason, setReason] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const paramPatientId = searchParams.get("patientId");
  React.useEffect(() => {
    if (!paramPatientId) return;
    supabase
      .from("patients")
      .select("*")
      .eq("id", paramPatientId)
      .single()
      .then(({ data }) => {
        if (data) setSelectedPatient(data as Patient);
      });
  }, [paramPatientId]);

  const { data: doctors = [] } = useQuery({
    queryKey: ["active-doctors"],
    queryFn: async () => {
      const { data } = await supabase.from("doctors").select("*").eq("is_active", true).order("full_name");
      return (data ?? []) as Doctor[];
    },
  });

  React.useEffect(() => {
    if (doctors.length > 0 && !doctorId) {
      setDoctorId(doctors[0].id);
    }
  }, [doctors, doctorId]);

  const { data: appointments = [], isLoading } = useQuery({
    queryKey: ["appointments", filterDate],
    queryFn: async () => {
      let q = supabase
        .from("appointments")
        .select("*, patients(id, patient_code, full_name, mobile, age_years, gender), doctors(id, full_name, qualification)")
        .order("appointment_date", { ascending: false })
        .order("token_number", { ascending: true });
      if (filterDate) q = q.eq("appointment_date", filterDate);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Appointment[];
    },
  });

  const { data: patientHits = [] } = useQuery({
    queryKey: ["apt-patient-search", patientSearch],
    enabled: patientSearch.trim().length >= 2,
    queryFn: async () => {
      const clean = patientSearch.replace(/[,%()]/g, " ").trim();
      const { data } = await supabase
        .from("patients")
        .select("*")
        .eq("is_active", true)
        .or(`full_name.ilike.%${clean}%,patient_code.ilike.%${clean}%,mobile.ilike.%${clean}%`)
        .limit(6);
      return (data ?? []) as Patient[];
    },
  });

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !doctorId) {
      notify("warning", "Missing fields", "Select both patient and doctor.");
      return;
    }
    setSaving(true);
    try {
      const { count } = await supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("appointment_date", aptDate)
        .eq("doctor_id", doctorId);

      const nextToken = (count ?? 0) + 1;

      const { error } = await supabase.from("appointments").insert({
        appointment_code: "",
        patient_id: selectedPatient.id,
        doctor_id: doctorId,
        appointment_date: aptDate,
        appointment_time: aptTime || null,
        token_number: nextToken,
        visit_type: visitType,
        status: "Scheduled",
        reason: reason.trim() || null,
        created_by: profile?.id ?? null,
      });
      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ["appointments"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setModalOpen(false);
      setReason("");
      notify("success", "Appointment booked", `Assigned Token #${nextToken} for ${selectedPatient.full_name}.`);
    } catch (err) {
      notify("error", "Booking failed", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (aptId: string, status: AppointmentStatus) => {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", aptId);
    if (error) {
      notify("error", "Update failed", error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["appointments"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-medical-600" />
            <span>Appointments &amp; Queue</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Schedule patient visits, issue token numbers, and check patients in.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            className="w-40"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
          <Button variant="outline" onClick={() => setFilterDate("")}>
            All Dates
          </Button>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Book Appointment</span>
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
              <th className="px-4 py-3">Token / Code</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Date &amp; Time</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  Loading appointments...
                </td>
              </tr>
            ) : appointments.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No appointments found for this date.
                </td>
              </tr>
            ) : (
              appointments.map((apt) => (
                <tr key={apt.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {apt.token_number && <Badge variant="blue">#{apt.token_number}</Badge>}
                      <span className="font-mono font-semibold text-slate-600">{apt.appointment_code}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/patients/${apt.patient_id}`)}
                      className="font-semibold text-slate-900 hover:text-medical-700"
                    >
                      {apt.patients?.full_name}
                    </button>
                    <p className="text-[11px] text-slate-500">
                      {apt.patients?.patient_code} • {apt.patients?.mobile}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{apt.doctors?.full_name}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {formatDisplayDate(apt.appointment_date)} {apt.appointment_time ? `• ${apt.appointment_time}` : ""}
                  </td>
                  <td className="px-4 py-3">{apt.visit_type}</td>
                  <td className="px-4 py-3">
                    <Select
                      className="h-8 w-36 text-xs"
                      value={apt.status}
                      onChange={(e) => handleStatusChange(apt.id, e.target.value as AppointmentStatus)}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(role === "doctor" || role === "admin") && (
                      <Button
                        size="sm"
                        variant="teal"
                        onClick={() =>
                          navigate(
                            `/consultations?patientId=${apt.patient_id}&appointmentId=${apt.id}`,
                          )
                        }
                      >
                        <ClipboardPlus className="h-3.5 w-3.5" />
                        <span>Consult</span>
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Book New Appointment">
        <form onSubmit={handleBook} className="space-y-4">
          {!selectedPatient ? (
            <div>
              <Label required>Search Patient</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="pl-9"
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  placeholder="Type name, SC-ID, or mobile..."
                />
              </div>
              {patientHits.length > 0 && (
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {patientHits.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPatient(p)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-medical-50"
                    >
                      <span>
                        <strong>{p.full_name}</strong> ({p.patient_code})
                      </span>
                      <span className="text-slate-500">{p.mobile}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-medical-200 bg-medical-50 px-3 py-2 text-xs">
              <span>
                <strong>{selectedPatient.full_name}</strong> ({selectedPatient.patient_code})
              </span>
              <Button size="sm" variant="ghost" onClick={() => setSelectedPatient(null)}>
                Change
              </Button>
            </div>
          )}

          <div>
            <Label required>Doctor</Label>
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} ({d.qualification})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label required>Date</Label>
              <Input type="date" value={aptDate} onChange={(e) => setAptDate(e.target.value)} />
            </div>
            <div>
              <Label>Time</Label>
              <Input type="time" value={aptTime} onChange={(e) => setAptTime(e.target.value)} />
            </div>
            <div>
              <Label>Visit Type</Label>
              <Select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value as Appointment["visit_type"])}
              >
                <option value="Consultation">Consultation</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Procedure">Procedure</option>
                <option value="Emergency">Emergency</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>Reason / Notes</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Toothache, Root Canal sitting 2..."
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Booking..." : "Confirm Appointment"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
