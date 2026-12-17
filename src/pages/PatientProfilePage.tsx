import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  ClipboardPlus,
  Download,
  Edit,
  FilePlus2,
  FileText,
  Printer,
  Trash2,
  Upload,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { recordAuditLog } from "@/lib/audit";
import { formatDisplayDate, formatDisplayDateTime, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/FormControls";
import { useToast } from "@/components/ui/Toast";
import type { Consultation, Patient, PatientDocument, Prescription } from "@/types/database";

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { role, profile } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = React.useState<"timeline" | "prescriptions" | "vitals" | "documents">(
    "timeline",
  );
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [uploadingDoc, setUploadingDoc] = React.useState(false);
  const [docType, setDocType] = React.useState("X-Ray");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const canViewClinical = role === "doctor" || role === "admin";

  const { data: patient, isLoading: loadingPatient } = useQuery({
    queryKey: ["patient", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase.from("patients").select("*").eq("id", id!).single();
      if (error) throw error;
      return data as Patient;
    },
  });

  const { data: consultations = [] } = useQuery({
    queryKey: ["patient-consultations", id, dateFrom, dateTo],
    enabled: Boolean(id) && canViewClinical,
    queryFn: async () => {
      let q = supabase
        .from("consultations")
        .select("*, doctors(id, full_name, qualification)")
        .eq("patient_id", id!)
        .order("consultation_date", { ascending: false });
      if (dateFrom) q = q.gte("consultation_date", `${dateFrom}T00:00:00`);
      if (dateTo) q = q.lte("consultation_date", `${dateTo}T23:59:59`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Consultation[];
    },
  });

  const { data: prescriptions = [] } = useQuery({
    queryKey: ["patient-prescriptions", id, dateFrom, dateTo],
    enabled: Boolean(id) && canViewClinical,
    queryFn: async () => {
      let q = supabase
        .from("prescriptions")
        .select("*, prescription_medicines(*)")
        .eq("patient_id", id!)
        .order("prescription_date", { ascending: false });
      if (dateFrom) q = q.gte("prescription_date", `${dateFrom}T00:00:00`);
      if (dateTo) q = q.lte("prescription_date", `${dateTo}T23:59:59`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Prescription[];
    },
  });

  const { data: documents = [] } = useQuery({
    queryKey: ["patient-documents", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patient_documents")
        .select("*")
        .eq("patient_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as PatientDocument[];
    },
  });

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !patient) return;

    setUploadingDoc(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${patient.id}/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await supabase.storage
        .from("medical-documents")
        .upload(storagePath, file, { contentType: file.type });

      if (uploadErr) throw uploadErr;

      const { error: dbErr } = await supabase.from("patient_documents").insert({
        patient_id: patient.id,
        title: file.name,
        document_type: docType,
        storage_bucket: "medical-documents",
        storage_path: storagePath,
        mime_type: file.type,
        file_size_bytes: file.size,
        uploaded_by: profile?.id ?? null,
      });
      if (dbErr) throw dbErr;

      if (profile) {
        await recordAuditLog({
          actorId: profile.id,
          actorRole: profile.role,
          actorName: profile.full_name,
          action: "DOCUMENT_UPLOAD",
          entityType: "patient",
          entityId: patient.id,
          summary: `Uploaded ${docType} (${file.name}) for ${patient.patient_code}`,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ["patient-documents", id] });
      notify("success", "Document uploaded", `${file.name} saved securely.`);
    } catch (err) {
      notify("error", "Upload failed", getErrorMessage(err));
    } finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownloadDocument = async (doc: PatientDocument) => {
    try {
      const { data, error } = await supabase.storage.from(doc.storage_bucket).download(doc.storage_path);
      if (error || !data) throw error ?? new Error("Download failed");
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      notify("error", "Could not download file", getErrorMessage(err));
    }
  };

  const handleDeleteDocument = async (doc: PatientDocument) => {
    try {
      await supabase.storage.from(doc.storage_bucket).remove([doc.storage_path]);
      const { error } = await supabase.from("patient_documents").delete().eq("id", doc.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["patient-documents", id] });
      notify("success", "Document removed");
    } catch (err) {
      notify("error", "Delete failed", getErrorMessage(err));
    }
  };

  if (loadingPatient) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading patient profile...</div>;
  }
  if (!patient) {
    return <div className="py-12 text-center text-sm text-rose-600">Patient record not found.</div>;
  }

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => navigate("/patients")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">{patient.full_name}</h1>
              <Badge variant="blue" className="font-mono">
                {patient.patient_code}
              </Badge>
              {patient.blood_group && <Badge variant="rose">{patient.blood_group}</Badge>}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {patient.age_years !== null ? `${patient.age_years} years` : "Age N/A"} • {patient.gender} • Mobile:{" "}
              {patient.mobile} • Registered: {formatDisplayDate(patient.registration_date)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => navigate(`/patients/${patient.id}/edit`)}>
            <Edit className="h-4 w-4" />
            <span>Edit Patient</span>
          </Button>
          <Button variant="outline" onClick={() => navigate(`/appointments?patientId=${patient.id}`)}>
            <CalendarPlus className="h-4 w-4" />
            <span>Book Appointment</span>
          </Button>
          {canViewClinical && (
            <>
              <Button variant="teal" onClick={() => navigate(`/consultations?patientId=${patient.id}`)}>
                <ClipboardPlus className="h-4 w-4" />
                <span>New Consultation</span>
              </Button>
              <Button onClick={() => navigate(`/prescriptions/new?patientId=${patient.id}`)}>
                <FilePlus2 className="h-4 w-4" />
                <span>New Prescription</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Allergy & Medical Alert Banner */}
      {(patient.known_allergies || patient.existing_conditions) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {patient.known_allergies && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold uppercase tracking-wide text-amber-800">Known Allergies</p>
                <p className="mt-0.5 text-sm font-medium">{patient.known_allergies}</p>
              </div>
            </div>
          )}
          {patient.existing_conditions && (
            <div className="rounded-xl border border-medical-200 bg-medical-50/70 p-3.5 text-xs text-medical-950">
              <p className="font-bold uppercase tracking-wide text-medical-800">Existing Medical Conditions</p>
              <p className="mt-0.5 text-sm font-medium">{patient.existing_conditions}</p>
            </div>
          )}
        </div>
      )}

      {/* Demographics Card */}
      <Card>
        <CardContent className="grid grid-cols-2 gap-4 text-xs md:grid-cols-4">
          <div>
            <p className="text-slate-400 font-medium">Address</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {[patient.address, patient.city, patient.state, patient.pin_code].filter(Boolean).join(", ") || "—"}
            </p>
          </div>
          <div>
            <p className="text-slate-400 font-medium">Alternate Mobile</p>
            <p className="mt-0.5 font-medium text-slate-800">{patient.alternate_mobile || "—"}</p>
          </div>
          <div>
            <p className="text-slate-400 font-medium">Date of Birth</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {patient.date_of_birth ? formatDisplayDate(patient.date_of_birth) : "—"}
            </p>
          </div>
          <div>
            <p className="text-slate-400 font-medium">Emergency Contact</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {patient.emergency_contact_name
                ? `${patient.emergency_contact_name} (${patient.emergency_contact_phone || "—"})`
                : "—"}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Date Filter & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: "timeline", label: "Clinical History", visible: canViewClinical },
            { id: "prescriptions", label: `Prescriptions (${prescriptions.length})`, visible: canViewClinical },
            { id: "vitals", label: "Vitals Log", visible: canViewClinical },
            { id: "documents", label: `Documents (${documents.length})`, visible: true },
          ]
            .filter((t) => t.visible)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-medical-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
        </div>

        {canViewClinical && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Filter dates:</span>
            <Input
              type="date"
              className="h-8 w-36 text-xs"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <span className="text-slate-400">to</span>
            <Input
              type="date"
              className="h-8 w-36 text-xs"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
            {(dateFrom || dateTo) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {!canViewClinical && activeTab !== "documents" ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          Clinical consultations and prescription records are restricted to Doctors and Administrators. Switch to the Documents tab to manage registration or referral files.
        </Card>
      ) : null}

      {canViewClinical && activeTab === "timeline" && (
        <div className="space-y-3">
          {consultations.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slate-500">
              No consultations recorded for this patient in the selected date range.
            </Card>
          ) : (
            consultations.map((c) => {
              const linkedRx = prescriptions.filter((rx) => rx.consultation_id === c.id);
              return (
                <Card key={c.id}>
                  <CardHeader className="py-3">
                    <div className="flex items-center gap-2.5">
                      <Badge variant={c.status === "completed" ? "green" : "amber"}>
                        {c.status.toUpperCase()}
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-medical-700">
                        {c.consultation_code}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatDisplayDateTime(c.consultation_date)}
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        • {c.doctors?.full_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/consultations?consultationId=${c.id}`)}
                      >
                        Open Consultation
                      </Button>
                      <Button
                        size="sm"
                        variant="teal"
                        onClick={() => navigate(`/prescriptions/new?consultationId=${c.id}`)}
                      >
                        Write Rx
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div>
                        <p className="font-semibold text-slate-500">Chief Complaint</p>
                        <p className="mt-0.5 text-slate-900">{c.chief_complaint || "—"}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Diagnosis</p>
                        <p className="mt-0.5 font-semibold text-medical-800">{c.diagnosis || "—"}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Vitals</p>
                        <p className="mt-0.5 text-slate-700">
                          {[
                            c.bp_systolic && c.bp_diastolic ? `BP ${c.bp_systolic}/${c.bp_diastolic}` : null,
                            c.pulse_rate ? `PR ${c.pulse_rate}` : null,
                            c.temperature_f ? `Temp ${c.temperature_f}°F` : null,
                            c.weight_kg ? `Wt ${c.weight_kg}kg` : null,
                            c.spo2 ? `SpO2 ${c.spo2}%` : null,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "Not recorded"}
                        </p>
                      </div>
                    </div>
                    {c.clinical_notes && (
                      <p className="rounded-lg bg-slate-50 p-2.5 text-slate-700">{c.clinical_notes}</p>
                    )}
                    {linkedRx.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="font-semibold text-slate-500">Prescriptions:</span>
                        {linkedRx.map((rx) => (
                          <Button
                            key={rx.id}
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/prescriptions/${rx.id}`)}
                          >
                            <FileText className="h-3.5 w-3.5 text-medical-600" />
                            <span>
                              {rx.prescription_code} ({rx.status})
                            </span>
                          </Button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {canViewClinical && activeTab === "prescriptions" && (
        <div className="space-y-3">
          {prescriptions.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slate-500">
              No prescriptions created for this patient yet.
            </Card>
          ) : (
            prescriptions.map((rx) => (
              <Card key={rx.id}>
                <CardHeader className="py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-medical-700">
                      {rx.prescription_code}
                    </span>
                    <Badge
                      variant={
                        rx.status === "finalized"
                          ? "green"
                          : rx.status === "superseded"
                            ? "slate"
                            : "amber"
                      }
                    >
                      {rx.status.toUpperCase()}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      {formatDisplayDateTime(rx.prescription_date)}
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      • {rx.doctor_snapshot?.full_name || "Doctor"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => navigate(`/prescriptions/${rx.id}`)}>
                      <Printer className="h-3.5 w-3.5" />
                      <span>Open / Reprint</span>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="text-xs space-y-2">
                  {rx.diagnosis && (
                    <p>
                      <span className="font-semibold text-slate-500">Diagnosis:</span>{" "}
                      <span className="font-medium text-slate-900">{rx.diagnosis}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(rx.prescription_medicines ?? []).map((m, idx) => (
                      <span
                        key={m.id ?? idx}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-800"
                      >
                        <strong>{m.medicine_name}</strong>
                        {m.dosage ? ` • ${m.dosage}` : ""}
                        {m.frequency ? ` • ${m.frequency}` : ""}
                        {m.duration ? ` • ${m.duration}` : ""}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {canViewClinical && activeTab === "vitals" && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">BP (mmHg)</th>
                <th className="px-4 py-3">Pulse (bpm)</th>
                <th className="px-4 py-3">Temp (°F)</th>
                <th className="px-4 py-3">Weight (kg)</th>
                <th className="px-4 py-3">Height (cm)</th>
                <th className="px-4 py-3">SpO2 (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {consultations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No vitals recorded yet.
                  </td>
                </tr>
              ) : (
                consultations.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium">{formatDisplayDateTime(c.consultation_date)}</td>
                    <td className="px-4 py-2.5">
                      {c.bp_systolic && c.bp_diastolic ? `${c.bp_systolic}/${c.bp_diastolic}` : "—"}
                    </td>
                    <td className="px-4 py-2.5">{c.pulse_rate ?? "—"}</td>
                    <td className="px-4 py-2.5">{c.temperature_f ?? "—"}</td>
                    <td className="px-4 py-2.5">{c.weight_kg ?? "—"}</td>
                    <td className="px-4 py-2.5">{c.height_cm ?? "—"}</td>
                    <td className="px-4 py-2.5">{c.spo2 ? `${c.spo2}%` : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {(activeTab === "documents" || !canViewClinical) && (
        <Card>
          <CardHeader>
            <CardTitle>Medical Documents &amp; X-Rays</CardTitle>
            <div className="flex items-center gap-2">
              <Select
                className="h-8 w-36 text-xs"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
              >
                {["X-Ray", "OPG", "Lab Report", "Prescription", "Consent Form", "Referral", "Other"].map(
                  (dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ),
                )}
              </Select>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={handleUploadDocument}
              />
              <Button
                size="sm"
                disabled={uploadingDoc}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingDoc ? "Uploading..." : "Upload File"}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {documents.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No medical documents uploaded for this patient yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{doc.title}</p>
                      <p className="text-slate-500">
                        {doc.document_type} • Uploaded {formatDisplayDateTime(doc.created_at)}
                        {doc.file_size_bytes ? ` • ${(doc.file_size_bytes / 1024).toFixed(1)} KB` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => handleDownloadDocument(doc)}>
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </Button>
                      {canViewClinical && (
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteDocument(doc)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
