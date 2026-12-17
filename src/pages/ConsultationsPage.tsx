import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Save,
  Search,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { recordAuditLog } from "@/lib/audit";
import { formatDisplayDateTime, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { useToast } from "@/components/ui/Toast";
import type { Consultation, Doctor, Patient, Prescription } from "@/types/database";

const COMMON_COMPLAINTS = [
  "Toothache",
  "Sensitivity to hot/cold",
  "Swelling in gums/cheek",
  "Bleeding gums",
  "Broken/decayed tooth",
  "Wisdom tooth pain",
  "Missing tooth replacement",
  "Routine dental checkup & scaling",
];

const COMMON_DIAGNOSES = [
  "Dental Caries",
  "Acute Pulpitis",
  "Periapical Abscess",
  "Gingivitis",
  "Chronic Periodontitis",
  "Impacted Mandibular Third Molar",
  "Fractured Tooth",
  "Aphthous Ulcer",
];

export function ConsultationsPage() {
  const { doctor: loggedInDoctor, role, profile, isOnline, dbHealthy } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const paramPatientId = searchParams.get("patientId");
  const paramAppointmentId = searchParams.get("appointmentId");
  const paramConsultationId = searchParams.get("consultationId");

  const [patientSearch, setPatientSearch] = React.useState("");
  const [selectedPatient, setSelectedPatient] = React.useState<Patient | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = React.useState<string>(loggedInDoctor?.id ?? "");
  const [editingConsultationId, setEditingConsultationId] = React.useState<string | null>(
    paramConsultationId,
  );

  // Clinical form state (kept safely in component memory even if internet drops)
  const [chiefComplaint, setChiefComplaint] = React.useState("");
  const [symptoms, setSymptoms] = React.useState("");
  const [diagnosis, setDiagnosis] = React.useState("");
  const [bpSystolic, setBpSystolic] = React.useState("");
  const [bpDiastolic, setBpDiastolic] = React.useState("");
  const [pulseRate, setPulseRate] = React.useState("");
  const [temperatureF, setTemperatureF] = React.useState("");
  const [weightKg, setWeightKg] = React.useState("");
  const [heightCm, setHeightCm] = React.useState("");
  const [spo2, setSpo2] = React.useState("");
  const [clinicalNotes, setClinicalNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const { data: doctors = [] } = useQuery({
    queryKey: ["active-doctors"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doctors")
        .select("*")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return (data ?? []) as Doctor[];
    },
  });

  React.useEffect(() => {
    if (loggedInDoctor?.id && !selectedDoctorId) {
      setSelectedDoctorId(loggedInDoctor.id);
    } else if (doctors.length > 0 && !selectedDoctorId) {
      setSelectedDoctorId(doctors[0].id);
    }
  }, [loggedInDoctor, doctors, selectedDoctorId]);

  // Load existing consultation if ?consultationId=...
  React.useEffect(() => {
    if (!paramConsultationId) return;
    (async () => {
      const { data, error } = await supabase
        .from("consultations")
        .select("*, patients(*)")
        .eq("id", paramConsultationId)
        .single();
      if (error || !data) return;
      const con = data as Consultation & { patients: Patient };
      setEditingConsultationId(con.id);
      setSelectedPatient(con.patients);
      setSelectedDoctorId(con.doctor_id);
      setChiefComplaint(con.chief_complaint ?? "");
      setSymptoms(con.symptoms ?? "");
      setDiagnosis(con.diagnosis ?? "");
      setBpSystolic(con.bp_systolic?.toString() ?? "");
      setBpDiastolic(con.bp_diastolic?.toString() ?? "");
      setPulseRate(con.pulse_rate?.toString() ?? "");
      setTemperatureF(con.temperature_f?.toString() ?? "");
      setWeightKg(con.weight_kg?.toString() ?? "");
      setHeightCm(con.height_cm?.toString() ?? "");
      setSpo2(con.spo2?.toString() ?? "");
      setClinicalNotes(con.clinical_notes ?? "");
    })();
  }, [paramConsultationId]);

  // Load patient if ?patientId=...
  React.useEffect(() => {
    if (!paramPatientId || paramConsultationId) return;
    (async () => {
      const { data } = await supabase.from("patients").select("*").eq("id", paramPatientId).single();
      if (data) setSelectedPatient(data as Patient);
    })();
  }, [paramPatientId, paramConsultationId]);

  // Quick patient search
  const { data: patientHits = [] } = useQuery({
    queryKey: ["consultation-patient-search", patientSearch],
    enabled: patientSearch.trim().length >= 2,
    queryFn: async () => {
      const clean = patientSearch.replace(/[,%()]/g, " ").trim();
      const { data, error } = await supabase
        .from("patients")
        .select("*")
        .eq("is_active", true)
        .or(`full_name.ilike.%${clean}%,patient_code.ilike.%${clean}%,mobile.ilike.%${clean}%`)
        .limit(8);
      if (error) throw error;
      return (data ?? []) as Patient[];
    },
  });

  // Draft consultations list (to resume unfinished consultations)
  const { data: draftConsultations = [] } = useQuery({
    queryKey: ["draft-consultations", loggedInDoctor?.id, role],
    queryFn: async () => {
      let q = supabase
        .from("consultations")
        .select("*, patients(id, patient_code, full_name, mobile, age_years, gender)")
        .eq("status", "draft")
        .order("updated_at", { ascending: false })
        .limit(10);
      if (role === "doctor" && loggedInDoctor?.id) {
        q = q.eq("doctor_id", loggedInDoctor.id);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Consultation[];
    },
  });

  // Previous prescriptions for selected patient
  const { data: previousRx = [] } = useQuery({
    queryKey: ["consultation-prev-rx", selectedPatient?.id],
    enabled: Boolean(selectedPatient?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("prescriptions")
        .select("id, prescription_code, prescription_date, diagnosis, status")
        .eq("patient_id", selectedPatient!.id)
        .order("prescription_date", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as Partial<Prescription>[];
    },
  });

  const appendChip = (current: string, value: string, setter: (v: string) => void) => {
    const items = current
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!items.includes(value)) {
      setter([...items, value].join(", "));
    }
  };

  const saveConsultation = async (targetStatus: "draft" | "completed", goToPrescription = false) => {
    if (!selectedPatient) {
      notify("warning", "Select a patient", "Please select a patient before saving the consultation.");
      return;
    }
    if (!selectedDoctorId) {
      notify("warning", "Select a doctor", "Please select the consulting doctor.");
      return;
    }
    if (!isOnline || !dbHealthy) {
      notify("warning", "Offline", "Your clinical notes are preserved on screen. Retry once connected.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        patient_id: selectedPatient.id,
        doctor_id: selectedDoctorId,
        appointment_id: paramAppointmentId || null,
        status: targetStatus,
        chief_complaint: chiefComplaint.trim() || null,
        symptoms: symptoms.trim() || null,
        diagnosis: diagnosis.trim() || null,
        bp_systolic: bpSystolic ? Number(bpSystolic) : null,
        bp_diastolic: bpDiastolic ? Number(bpDiastolic) : null,
        pulse_rate: pulseRate ? Number(pulseRate) : null,
        temperature_f: temperatureF ? Number(temperatureF) : null,
        weight_kg: weightKg ? Number(weightKg) : null,
        height_cm: heightCm ? Number(heightCm) : null,
        spo2: spo2 ? Number(spo2) : null,
        clinical_notes: clinicalNotes.trim() || null,
      };

      let savedId = editingConsultationId;

      if (editingConsultationId) {
        const { error } = await supabase
          .from("consultations")
          .update(payload)
          .eq("id", editingConsultationId);
        if (error) throw error;
      } else {
        const { data: created, error } = await supabase
          .from("consultations")
          .insert({
            ...payload,
            consultation_code: "",
            created_by: profile?.id ?? null,
          })
          .select("id, consultation_code")
          .single();
        if (error || !created) throw error ?? new Error("Failed to save consultation");
        savedId = created.id;
        setEditingConsultationId(created.id);

        if (profile) {
          await recordAuditLog({
            actorId: profile.id,
            actorRole: profile.role,
            actorName: profile.full_name,
            action: "CONSULTATION_CREATE",
            entityType: "consultation",
            entityId: created.id,
            summary: `Created consultation ${created.consultation_code} for ${selectedPatient.patient_code}`,
          });
        }
      }

      if (targetStatus === "completed" && paramAppointmentId) {
        await supabase
          .from("appointments")
          .update({ status: "Completed" })
          .eq("id", paramAppointmentId);
      }

      await queryClient.invalidateQueries({ queryKey: ["draft-consultations"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });

      notify(
        "success",
        targetStatus === "draft" ? "Draft saved" : "Consultation completed",
        `Consultation for ${selectedPatient.full_name} saved to Supabase.`,
      );

      if (goToPrescription && savedId) {
        navigate(`/prescriptions/new?consultationId=${savedId}`);
      }
    } catch (err) {
      notify("error", "Could not save consultation", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-medical-600" />
            <span>Doctor Consultation Workspace</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Record vitals, symptoms, diagnosis, and proceed directly to prescription generation.
          </p>
        </div>

        {draftConsultations.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Resume Draft:</span>
            <Select
              className="h-8 w-64 text-xs"
              value=""
              onChange={(e) => {
                if (e.target.value) setSearchParams({ consultationId: e.target.value });
              }}
            >
              <option value="">Select unfinished draft ({draftConsultations.length})</option>
              {draftConsultations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.consultation_code} — {d.patients?.full_name} ({d.patients?.patient_code})
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* Patient Selection Bar */}
      {!selectedPatient ? (
        <Card>
          <CardHeader>
            <CardTitle>Select Patient for Consultation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                className="pl-9"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Type patient name, SC-2026-..., or mobile number..."
              />
            </div>

            {patientHits.length > 0 && (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {patientHits.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPatient(p);
                      setPatientSearch("");
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-medical-50"
                  >
                    <div>
                      <span className="font-mono font-bold text-medical-700 mr-2">{p.patient_code}</span>
                      <span className="font-semibold text-slate-900">{p.full_name}</span>
                      <span className="ml-2 text-slate-500">
                        • {p.age_years ?? "—"} yrs • {p.gender} • {p.mobile}
                      </span>
                    </div>
                    <Badge variant="teal">Select</Badge>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Patient Context Sidebar */}
          <div className="space-y-4 lg:col-span-4">
            <Card className="border-medical-200">
              <CardHeader className="bg-medical-50/50 py-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-medical-600" />
                  <CardTitle>{selectedPatient.full_name}</CardTitle>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelectedPatient(null);
                    setEditingConsultationId(null);
                    setSearchParams({});
                  }}
                >
                  Change
                </Button>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-medical-700">
                    {selectedPatient.patient_code}
                  </span>
                  <span className="text-slate-600">
                    {selectedPatient.age_years ?? "—"} yrs • {selectedPatient.gender}
                  </span>
                </div>
                <p className="text-slate-600">Mobile: {selectedPatient.mobile}</p>

                {selectedPatient.known_allergies && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-950">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Allergies</span>
                    </div>
                    <p className="mt-0.5">{selectedPatient.known_allergies}</p>
                  </div>
                )}

                {selectedPatient.existing_conditions && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="font-semibold text-slate-600">Medical History</p>
                    <p className="mt-0.5 text-slate-800">{selectedPatient.existing_conditions}</p>
                  </div>
                )}

                <div>
                  <Label>Consulting Doctor</Label>
                  <Select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    disabled={role === "doctor" && Boolean(loggedInDoctor)}
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.qualification})
                      </option>
                    ))}
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3">
                <CardTitle>Recent Prescriptions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {previousRx.length === 0 ? (
                  <p className="text-slate-400">No previous prescriptions.</p>
                ) : (
                  previousRx.map((rx) => (
                    <button
                      key={rx.id}
                      type="button"
                      onClick={() => navigate(`/prescriptions/${rx.id}`)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"
                    >
                      <div>
                        <p className="font-mono font-semibold text-medical-700">{rx.prescription_code}</p>
                        <p className="text-slate-500 truncate max-w-[180px]">
                          {rx.diagnosis || "No diagnosis"}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDisplayDateTime(rx.prescription_date)}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Consultation Clinical Form */}
          <div className="space-y-4 lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle>Vitals &amp; Measurements</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div>
                  <Label>BP Systolic</Label>
                  <Input
                    type="number"
                    placeholder="120"
                    value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                  />
                </div>
                <div>
                  <Label>BP Diastolic</Label>
                  <Input
                    type="number"
                    placeholder="80"
                    value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Pulse (bpm)</Label>
                  <Input
                    type="number"
                    placeholder="76"
                    value={pulseRate}
                    onChange={(e) => setPulseRate(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Temp (°F)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="98.6"
                    value={temperatureF}
                    onChange={(e) => setTemperatureF(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Weight (kg)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="64"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Height (cm)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    placeholder="168"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                </div>
                <div>
                  <Label>SpO2 (%)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="99"
                    value={spo2}
                    onChange={(e) => setSpo2(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Clinical Assessment</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Chief Complaint</Label>
                  <Input
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="Primary reason for visit..."
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {COMMON_COMPLAINTS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => appendChip(chiefComplaint, item, setChiefComplaint)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700 hover:border-medical-300 hover:bg-medical-50"
                      >
                        + {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label>Symptoms</Label>
                  <Textarea
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="Onset, duration, severity, associated symptoms..."
                  />
                </div>

                <div>
                  <Label>Doctor Diagnosis</Label>
                  <Input
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Enter clinical diagnosis..."
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {COMMON_DIAGNOSES.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => appendChip(diagnosis, item, setDiagnosis)}
                        className="rounded-full border border-teal-200 bg-teal-50/70 px-2.5 py-0.5 text-[11px] text-clinicTeal-700 hover:bg-teal-100"
                      >
                        + {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label>Additional Clinical Notes</Label>
                  <Textarea
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Intraoral findings, radiographic observations, procedure notes..."
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                variant="outline"
                disabled={saving}
                onClick={() => saveConsultation("draft", false)}
              >
                <Save className="h-4 w-4" />
                <span>Save Draft</span>
              </Button>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => saveConsultation("completed", false)}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Complete Consultation</span>
              </Button>
              <Button
                size="lg"
                disabled={saving}
                onClick={() => saveConsultation("completed", true)}
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Complete &amp; Create Prescription</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
