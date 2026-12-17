import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Eye,
  FileEdit,
  FileText,
  Lock,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useHospitalSettings, DEFAULT_HOSPITAL_SETTINGS } from "@/hooks/useHospitalSettings";
import { recordAuditLog } from "@/lib/audit";
import { buildPrescriptionPrintHtml } from "@/lib/prescriptionPrintHtml";
import { getErrorMessage } from "@/lib/utils";
import { PrescriptionDocument, type PrescriptionPreviewData } from "@/components/prescription/PrescriptionDocument";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type {
  Consultation,
  Doctor,
  MedicineCatalogueItem,
  MedicineTemplate,
  Patient,
  Prescription,
  PrescriptionMedicine,
  VitalsSnapshot,
} from "@/types/database";
import type { PrinterDevice } from "../../electron/preload";

const FREQUENCY_SUGGESTIONS = [
  "Once daily (1-0-0)",
  "Twice daily (1-0-1)",
  "Three times daily (1-1-1)",
  "Four times daily (1-1-1-1)",
  "At bedtime (0-0-1)",
  "SOS (When required)",
  "As directed by doctor",
];

const DURATION_SUGGESTIONS = ["3 days", "5 days", "7 days", "10 days", "14 days", "30 days"];

const ROUTE_OPTIONS = ["Oral", "Topical", "Oral Rinse", "Sublingual", "Intramuscular", "Intravenous", "Nasal", "Eye/Ear Drops"];

const FOOD_TIMING_OPTIONS = ["After Food", "Before Food", "With Food", "Empty Stomach", "At Bedtime", "Anytime"];

function emptyMedicine(sortOrder: number): PrescriptionMedicine {
  return {
    sort_order: sortOrder,
    medicine_catalogue_id: null,
    medicine_name: "",
    generic_name: "",
    strength: "",
    dosage: "1 Tab",
    frequency: "Twice daily (1-0-1)",
    duration: "5 days",
    quantity: "",
    route: "Oral",
    food_timing: "After Food",
    instructions: "",
    additional_notes: "",
  };
}

export function PrescriptionEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { profile, doctor: loggedInDoctor, role, isOnline, dbHealthy } = useAuth();
  const { data: hospitalSettings } = useHospitalSettings();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const paramPatientId = searchParams.get("patientId");
  const paramConsultationId = searchParams.get("consultationId");

  const [rxId, setRxId] = React.useState<string | null>(id ?? null);
  const [prescriptionCode, setPrescriptionCode] = React.useState<string>("");
  const [prescriptionDate, setPrescriptionDate] = React.useState<string>(new Date().toISOString());
  const [status, setStatus] = React.useState<"draft" | "finalized" | "superseded">("draft");
  const [consultationId, setConsultationId] = React.useState<string | null>(paramConsultationId);

  const [patient, setPatient] = React.useState<Patient | null>(null);
  const [walkInName, setWalkInName] = React.useState("");
  const [walkInMobile, setWalkInMobile] = React.useState("");
  const [walkInAge, setWalkInAge] = React.useState("");
  const [walkInGender, setWalkInGender] = React.useState<"Male" | "Female" | "Other">("Male");
  const [showPatientHits, setShowPatientHits] = React.useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = React.useState<string>(loggedInDoctor?.id ?? "");

  // Clinical & Advice fields
  const [diagnosis, setDiagnosis] = React.useState("");
  const [symptoms, setSymptoms] = React.useState("");
  const [allergies, setAllergies] = React.useState("");
  const [vitals, setVitals] = React.useState<VitalsSnapshot>({});
  const [clinicalNotes, setClinicalNotes] = React.useState("");
  const [medicines, setMedicines] = React.useState<PrescriptionMedicine[]>([]);
  const [dietRestrictions, setDietRestrictions] = React.useState("");
  const [precautions, setPrecautions] = React.useState("");
  const [generalAdvice, setGeneralAdvice] = React.useState("");
  const [additionalInstructions, setAdditionalInstructions] = React.useState("");
  const [followUpDate, setFollowUpDate] = React.useState("");

  // Snapshots for finalized prescriptions
  const [savedHospitalSnapshot, setSavedHospitalSnapshot] = React.useState<Prescription["hospital_snapshot"] | null>(null);
  const [savedDoctorSnapshot, setSavedDoctorSnapshot] = React.useState<Prescription["doctor_snapshot"] | null>(null);
  const [savedPatientSnapshot, setSavedPatientSnapshot] = React.useState<Prescription["patient_snapshot"] | null>(null);

  // Medicine search & UI controls
  const [editorTab, setEditorTab] = React.useState<"prescription" | "extra">("prescription");
  const [medSearch, setMedSearch] = React.useState("");
  const [previewZoom, setPreviewZoom] = React.useState<number>(0.64);
  const [fullPreviewOpen, setFullPreviewOpen] = React.useState(false);
  const [reviewModalOpen, setReviewModalOpen] = React.useState(false);
  const [printAfterFinalize, setPrintAfterFinalize] = React.useState(false);
  const [doctorApprovedCheck, setDoctorApprovedCheck] = React.useState(false);
  const [amendModalOpen, setAmendModalOpen] = React.useState(false);
  const [amendReason, setAmendReason] = React.useState("");
  const [templateModalOpen, setTemplateModalOpen] = React.useState(false);
  const [newTemplateName, setNewTemplateName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [printing, setPrinting] = React.useState(false);

  // Windows printers
  const [printers, setPrinters] = React.useState<PrinterDevice[]>([]);
  const [selectedPrinter, setSelectedPrinter] = React.useState<string>("");

  const isLocked = status !== "draft";

  React.useEffect(() => {
    setRxId(id ?? null);
  }, [id]);

  // Load Windows printers via Electron preload bridge
  React.useEffect(() => {
    async function loadPrinters() {
      if (!window.smileCareAPI) return;
      try {
        const list = await window.smileCareAPI.listPrinters();
        setPrinters(list);
        const preferred = hospitalSettings?.default_printer_name;
        if (preferred && list.some((p) => p.name === preferred)) {
          setSelectedPrinter(preferred);
        } else {
          const def = list.find((p) => p.isDefault);
          if (def) setSelectedPrinter(def.name);
        }
      } catch {
        // Ignore outside Electron
      }
    }
    loadPrinters();
  }, [hospitalSettings?.default_printer_name]);

  const { data: doctors = [] } = useQuery({
    queryKey: ["active-doctors"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doctors")
        .select("*, departments(name)")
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

  const { data: catalogue = [] } = useQuery({
    queryKey: ["medicine-catalogue-active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("medicine_catalogue")
        .select("*")
        .eq("is_active", true)
        .order("medicine_name");
      if (error) throw error;
      return (data ?? []) as MedicineCatalogueItem[];
    },
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["medicine-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("medicine_templates")
        .select("*")
        .eq("is_active", true)
        .order("template_name");
      if (error) throw error;
      return (data ?? []) as MedicineTemplate[];
    },
  });

  // Load existing prescription by :id
  React.useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from("prescriptions")
        .select("*, patients(*), prescription_medicines(*)")
        .eq("id", id)
        .single();
      if (!active) return;
      if (error || !data) {
        notify("error", "Prescription not found", error?.message);
        navigate("/prescriptions");
        return;
      }
      const rx = data as Prescription & { patients: Patient };
      setPrescriptionCode(rx.prescription_code);
      setPrescriptionDate(rx.prescription_date);
      setStatus(rx.status);
      setConsultationId(rx.consultation_id);
      setPatient(rx.patients);
      setWalkInName(rx.patients?.full_name ?? rx.patient_snapshot?.full_name ?? "");
      setSelectedDoctorId(rx.doctor_id);
      setDiagnosis(rx.diagnosis ?? "");
      setSymptoms(rx.symptoms ?? "");
      setAllergies(rx.allergies_snapshot ?? "");
      setVitals(rx.vitals_snapshot ?? {});
      setClinicalNotes(rx.clinical_notes ?? "");
      setDietRestrictions(rx.diet_restrictions ?? "");
      setPrecautions(rx.precautions ?? "");
      setGeneralAdvice(rx.general_advice ?? "");
      setAdditionalInstructions(rx.additional_instructions ?? "");
      setFollowUpDate(rx.follow_up_date ?? "");
      setSavedHospitalSnapshot(rx.hospital_snapshot ?? null);
      setSavedDoctorSnapshot(rx.doctor_snapshot ?? null);
      setSavedPatientSnapshot(rx.patient_snapshot ?? null);
      const sortedMeds = [...(rx.prescription_medicines ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
      );
      setMedicines(sortedMeds);
    })();
    return () => {
      active = false;
    };
  }, [id, navigate, notify]);

  // Pre-fill from consultation if ?consultationId=...
  React.useEffect(() => {
    if (id || !paramConsultationId) return;
    (async () => {
      const { data, error } = await supabase
        .from("consultations")
        .select("*, patients(*)")
        .eq("id", paramConsultationId)
        .single();
      if (error || !data) return;
      const con = data as Consultation & { patients: Patient };
      setConsultationId(con.id);
      setPatient(con.patients);
      setWalkInName(con.patients?.full_name ?? "");
      setSelectedDoctorId(con.doctor_id);
      setDiagnosis(con.diagnosis ?? "");
      setSymptoms([con.chief_complaint, con.symptoms].filter(Boolean).join(" — "));
      setAllergies(con.patients?.known_allergies ?? "");
      setClinicalNotes(con.clinical_notes ?? "");
      setVitals({
        bp: con.bp_systolic && con.bp_diastolic ? `${con.bp_systolic}/${con.bp_diastolic} mmHg` : undefined,
        pulse: con.pulse_rate ? `${con.pulse_rate} bpm` : undefined,
        temperature: con.temperature_f ? `${con.temperature_f} °F` : undefined,
        weight: con.weight_kg ? `${con.weight_kg} kg` : undefined,
        height: con.height_cm ? `${con.height_cm} cm` : undefined,
        spo2: con.spo2 ? `${con.spo2}%` : undefined,
      });
    })();
  }, [id, paramConsultationId]);

  // Pre-fill from patient if ?patientId=...
  React.useEffect(() => {
    if (id || paramConsultationId || !paramPatientId) return;
    (async () => {
      const { data } = await supabase.from("patients").select("*").eq("id", paramPatientId).single();
      if (data) {
        const pt = data as Patient;
        setPatient(pt);
        setWalkInName(pt.full_name);
        setAllergies(pt.known_allergies ?? "");
      }
    })();
  }, [id, paramConsultationId, paramPatientId]);

  // Quick patient search as user types in Patient Name
  const { data: patientHits = [] } = useQuery({
    queryKey: ["rx-patient-search", walkInName],
    enabled: !patient && walkInName.trim().length >= 2,
    queryFn: async () => {
      const clean = walkInName.replace(/[,%()]/g, " ").trim();
      const { data } = await supabase
        .from("patients")
        .select("*")
        .eq("is_active", true)
        .or(`full_name.ilike.%${clean}%,patient_code.ilike.%${clean}%,mobile.ilike.%${clean}%`)
        .limit(8);
      return (data ?? []) as Patient[];
    },
  });

  const filteredCatalogue = React.useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) {
      const priorityNames = [
        "tab. augmentin 625 duo",
        "tab. clavam 625",
        "tab. zerodol-sp",
        "tab. ketorol-dt",
        "tab. pan-d",
        "tab. metrogyl 400",
        "tab. dolo 650",
        "hexidine mouthwash",
      ];
      const priority = priorityNames
        .map((name) => catalogue.find((c) => c.medicine_name.toLowerCase() === name))
        .filter((c): c is MedicineCatalogueItem => Boolean(c));
      if (priority.length >= 6) return priority;
      return catalogue.slice(0, 8);
    }
    return catalogue
      .filter(
        (m) =>
          m.medicine_name.toLowerCase().includes(q) ||
          (m.generic_name ?? "").toLowerCase().includes(q) ||
          (m.category ?? "").toLowerCase().includes(q) ||
          (m.strength ?? "").toLowerCase().includes(q),
      )
      .slice(0, 15);
  }, [catalogue, medSearch]);

  const currentDoctor = React.useMemo(
    () => doctors.find((d) => d.id === selectedDoctorId) ?? loggedInDoctor ?? doctors[0] ?? null,
    [doctors, selectedDoctorId, loggedInDoctor],
  );

  // Download doctor's signature image as data URL if configured
  const [doctorSigDataUrl, setDoctorSigDataUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let active = true;
    async function loadSig() {
      const sigPath = currentDoctor?.signature_storage_path;
      if (!sigPath) {
        setDoctorSigDataUrl(null);
        return;
      }
      const { data: blob } = await supabase.storage.from("hospital-assets").download(sigPath);
      if (!blob || !active) return;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (active) setDoctorSigDataUrl(String(reader.result ?? ""));
      };
      reader.readAsDataURL(blob);
    }
    loadSig();
    return () => {
      active = false;
    };
  }, [currentDoctor?.signature_storage_path]);

  const addMedicineFromCatalogue = (item: MedicineCatalogueItem) => {
    if (isLocked) return;
    setMedicines((prev) => [
      ...prev,
      {
        sort_order: prev.length + 1,
        medicine_catalogue_id: item.id,
        medicine_name: item.medicine_name,
        generic_name: item.generic_name ?? "",
        strength: item.strength ?? "",
        dosage: item.default_dosage ?? "1 Tab",
        frequency: item.default_frequency ?? "Twice daily (1-0-1)",
        duration: item.default_duration ?? "5 days",
        quantity: "",
        route: item.default_route ?? "Oral",
        food_timing: item.default_food_timing ?? "After Food",
        instructions: item.default_instructions ?? "",
        additional_notes: "",
      },
    ]);
    setMedSearch("");
  };

  const applyTemplate = (templateId: string) => {
    if (isLocked || !templateId) return;
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setMedicines((prev) => {
      const startOrder = prev.length + 1;
      const added: PrescriptionMedicine[] = tpl.items.map((item, idx) => ({
        sort_order: startOrder + idx,
        medicine_catalogue_id: item.medicine_catalogue_id ?? null,
        medicine_name: item.medicine_name,
        generic_name: item.generic_name ?? "",
        strength: item.strength ?? "",
        dosage: item.dosage ?? "1 Tab",
        frequency: item.frequency ?? "Twice daily (1-0-1)",
        duration: item.duration ?? "5 days",
        quantity: item.quantity ?? "",
        route: item.route ?? "Oral",
        food_timing: item.food_timing ?? "After Food",
        instructions: item.instructions ?? "",
        additional_notes: item.additional_notes ?? "",
      }));
      return [...prev, ...added];
    });
    notify("success", "Template applied", `Added ${tpl.items.length} medicines from "${tpl.template_name}".`);
  };

  const updateMedicine = (index: number, patch: Partial<PrescriptionMedicine>) => {
    setMedicines((prev) => prev.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  };

  const moveMedicine = (index: number, delta: -1 | 1) => {
    setMedicines((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy.map((m, i) => ({ ...m, sort_order: i + 1 }));
    });
  };

  const removeMedicine = (index: number) => {
    setMedicines((prev) =>
      prev.filter((_, i) => i !== index).map((m, i) => ({ ...m, sort_order: i + 1 })),
    );
  };

  const previewData: PrescriptionPreviewData = React.useMemo(() => {
    const activeHospital =
      status !== "draft" && savedHospitalSnapshot && Object.keys(savedHospitalSnapshot).length > 0
        ? {
            ...DEFAULT_HOSPITAL_SETTINGS,
            ...savedHospitalSnapshot,
            logoDataUrl: savedHospitalSnapshot.logo_data_url ?? hospitalSettings?.logoDataUrl,
          }
        : (hospitalSettings ?? DEFAULT_HOSPITAL_SETTINGS);

    const activeDoctor =
      status !== "draft" && savedDoctorSnapshot && Object.keys(savedDoctorSnapshot).length > 0
        ? {
            ...savedDoctorSnapshot,
            signatureDataUrl: savedDoctorSnapshot.signature_data_url ?? doctorSigDataUrl,
          }
        : {
            ...(currentDoctor ?? {}),
            department_name: currentDoctor?.departments?.name,
            signatureDataUrl: doctorSigDataUrl,
          };

    const activePatient =
      status !== "draft" && savedPatientSnapshot && Object.keys(savedPatientSnapshot).length > 0
        ? savedPatientSnapshot
        : (patient ?? {
            full_name: walkInName.trim(),
            mobile: walkInMobile.trim() || undefined,
            age_years: walkInAge ? Number(walkInAge) : null,
            gender: walkInGender,
          });

    return {
      prescriptionCode: prescriptionCode || "DRAFT",
      prescriptionDate,
      status,
      hospital: activeHospital,
      doctor: activeDoctor,
      clinicDoctors: doctors,
      patient: activePatient,
      diagnosis,
      symptoms,
      allergies,
      vitals,
      clinicalNotes,
      medicines,
      dietRestrictions,
      precautions,
      generalAdvice,
      additionalInstructions,
      followUpDate,
    };
  }, [
    status,
    savedHospitalSnapshot,
    savedDoctorSnapshot,
    savedPatientSnapshot,
    hospitalSettings,
    currentDoctor,
    doctorSigDataUrl,
    doctors,
    patient,
    walkInName,
    walkInMobile,
    walkInAge,
    walkInGender,
    prescriptionCode,
    prescriptionDate,
    diagnosis,
    symptoms,
    allergies,
    vitals,
    clinicalNotes,
    medicines,
    dietRestrictions,
    precautions,
    generalAdvice,
    additionalInstructions,
    followUpDate,
  ]);

  interface SavedRxResult {
    id: string;
    code: string;
    patient: Patient;
    preview: PrescriptionPreviewData;
  }

  const savePrescriptionRecord = async (finalize: boolean): Promise<SavedRxResult | null> => {
    const trimmedName = (patient?.full_name ?? walkInName).trim();
    if (!trimmedName) {
      notify("warning", "Enter patient name", "Please enter the patient name before saving.");
      return null;
    }
    if (!currentDoctor) {
      notify("warning", "Select a doctor", "Please select the prescribing doctor.");
      return null;
    }
    const validMeds = medicines.filter((m) => m.medicine_name.trim().length > 0);
    if (finalize && validMeds.length === 0) {
      notify("warning", "No medicines added", "Add at least one medicine before finalizing.");
      return null;
    }
    if (!isOnline || !dbHealthy) {
      notify("warning", "Offline", "Cannot save to Supabase Cloud while offline. Your form remains intact.");
      return null;
    }

    setSaving(true);
    try {
      // Auto-register walk-in patient if not selected from existing list
      let targetPatient = patient;
      if (!targetPatient) {
        const localToday = format(new Date(), "yyyy-MM-dd");
        const { data: createdPt, error: ptErr } = await supabase
          .from("patients")
          .insert({
            patient_code: "",
            full_name: trimmedName,
            age_years: walkInAge ? Number(walkInAge) : null,
            gender: walkInGender,
            mobile: walkInMobile.trim() || "Walk-in",
            known_allergies: allergies.trim() || null,
            registration_date: localToday,
            created_by: profile?.id ?? null,
          })
          .select("*")
          .single();

        if (ptErr || !createdPt) throw ptErr ?? new Error("Failed to register walk-in patient");
        targetPatient = createdPt as Patient;
        setPatient(targetPatient);

        if (profile) {
          await recordAuditLog({
            actorId: profile.id,
            actorRole: profile.role,
            actorName: profile.full_name,
            action: "PATIENT_CREATE",
            entityType: "patient",
            entityId: targetPatient.id,
            summary: `Registered walk-in patient ${targetPatient.patient_code} (${targetPatient.full_name}) via Prescription`,
          });
        }
      }

      const hospSnap = {
        ...(hospitalSettings ?? DEFAULT_HOSPITAL_SETTINGS),
        logo_data_url: hospitalSettings?.logoDataUrl ?? undefined,
      };
      const docSnap = {
        id: currentDoctor.id,
        full_name: currentDoctor.full_name,
        display_name_mr: currentDoctor.display_name_mr,
        qualification: currentDoctor.qualification,
        qualification_mr: currentDoctor.qualification_mr,
        registration_number: currentDoctor.registration_number,
        phone: currentDoctor.phone,
        department_name: currentDoctor.departments?.name,
        signature_data_url: doctorSigDataUrl ?? undefined,
      };
      const ptSnap = {
        id: targetPatient.id,
        patient_code: targetPatient.patient_code,
        full_name: targetPatient.full_name,
        age_years: targetPatient.age_years,
        gender: targetPatient.gender,
        mobile: targetPatient.mobile,
      };

      const rxPayload = {
        consultation_id: consultationId || null,
        patient_id: targetPatient.id,
        doctor_id: currentDoctor.id,
        prescription_date: prescriptionDate || new Date().toISOString(),
        status: finalize ? "finalized" : "draft",
        diagnosis: diagnosis.trim() || null,
        symptoms: symptoms.trim() || null,
        allergies_snapshot: allergies.trim() || null,
        vitals_snapshot: vitals,
        clinical_notes: clinicalNotes.trim() || null,
        diet_restrictions: dietRestrictions.trim() || null,
        precautions: precautions.trim() || null,
        general_advice: generalAdvice.trim() || null,
        additional_instructions: additionalInstructions.trim() || null,
        follow_up_date: followUpDate || null,
        hospital_snapshot: hospSnap,
        doctor_snapshot: docSnap,
        patient_snapshot: ptSnap,
        doctor_approved: finalize,
        finalized_at: finalize ? new Date().toISOString() : null,
        finalized_by: finalize ? profile?.id ?? null : null,
      };

      let targetRxId = rxId;
      let targetRxCode = prescriptionCode;

      if (targetRxId) {
        // First update medicines while still in draft
        const { error: delMedErr } = await supabase
          .from("prescription_medicines")
          .delete()
          .eq("prescription_id", targetRxId);
        if (delMedErr) throw delMedErr;

        if (validMeds.length > 0) {
          const { error: insMedErr } = await supabase.from("prescription_medicines").insert(
            validMeds.map((m, i) => ({
              prescription_id: targetRxId!,
              medicine_catalogue_id: m.medicine_catalogue_id || null,
              sort_order: i + 1,
              medicine_name: m.medicine_name.trim(),
              generic_name: m.generic_name?.trim() || null,
              strength: m.strength?.trim() || null,
              dosage: m.dosage?.trim() || null,
              frequency: m.frequency?.trim() || null,
              duration: m.duration?.trim() || null,
              quantity: m.quantity?.trim() || null,
              route: m.route?.trim() || null,
              food_timing: m.food_timing?.trim() || null,
              instructions: m.instructions?.trim() || null,
              additional_notes: m.additional_notes?.trim() || null,
            })),
          );
          if (insMedErr) throw insMedErr;
        }

        const { error: updErr } = await supabase
          .from("prescriptions")
          .update(rxPayload)
          .eq("id", targetRxId);
        if (updErr) throw updErr;
      } else {
        const { data: createdRx, error: insRxErr } = await supabase
          .from("prescriptions")
          .insert({
            ...rxPayload,
            status: "draft", // insert as draft first so medicines can attach cleanly, then finalize if needed
            doctor_approved: false,
            finalized_at: null,
            finalized_by: null,
            prescription_code: "",
            created_by: profile?.id ?? null,
          })
          .select("id, prescription_code, prescription_date")
          .single();

        if (insRxErr || !createdRx) throw insRxErr ?? new Error("Failed to create prescription");
        targetRxId = createdRx.id;
        targetRxCode = createdRx.prescription_code;
        setRxId(createdRx.id);
        setPrescriptionCode(createdRx.prescription_code);
        setPrescriptionDate(createdRx.prescription_date);

        if (validMeds.length > 0) {
          const { error: insMedErr } = await supabase.from("prescription_medicines").insert(
            validMeds.map((m, i) => ({
              prescription_id: targetRxId!,
              medicine_catalogue_id: m.medicine_catalogue_id || null,
              sort_order: i + 1,
              medicine_name: m.medicine_name.trim(),
              generic_name: m.generic_name?.trim() || null,
              strength: m.strength?.trim() || null,
              dosage: m.dosage?.trim() || null,
              frequency: m.frequency?.trim() || null,
              duration: m.duration?.trim() || null,
              quantity: m.quantity?.trim() || null,
              route: m.route?.trim() || null,
              food_timing: m.food_timing?.trim() || null,
              instructions: m.instructions?.trim() || null,
              additional_notes: m.additional_notes?.trim() || null,
            })),
          );
          if (insMedErr) throw insMedErr;
        }

        if (finalize) {
          const { error: finErr } = await supabase
            .from("prescriptions")
            .update({
              status: "finalized",
              doctor_approved: true,
              finalized_at: new Date().toISOString(),
              finalized_by: profile?.id ?? null,
            })
            .eq("id", targetRxId);
          if (finErr) throw finErr;
        }
      }

      const nextPreview: PrescriptionPreviewData = {
        ...previewData,
        prescriptionCode: targetRxCode || "DRAFT",
        status: finalize ? "finalized" : "draft",
        patient: ptSnap,
        doctor: docSnap,
        hospital: hospSnap,
      };

      if (finalize && targetRxId) {
        setStatus("finalized");
        setSavedHospitalSnapshot(hospSnap);
        setSavedDoctorSnapshot(docSnap);
        setSavedPatientSnapshot(ptSnap);

        // Archive PDF to Supabase Storage if running in Electron
        if (window.smileCareAPI) {
          try {
            const html = await buildPrescriptionPrintHtml(nextPreview);
            const pdfRes = await window.smileCareAPI.exportPdf({
              html,
              defaultFileName: `${targetRxCode}.pdf`,
              saveDialog: false,
            });
            if (pdfRes.success && pdfRes.pdfBase64) {
              const bytes = Uint8Array.from(atob(pdfRes.pdfBase64), (c) => c.charCodeAt(0));
              const storagePath = `${targetPatient.id}/${targetRxCode}.pdf`;
              const { error: upErr } = await supabase.storage
                .from("prescription-pdfs")
                .upload(storagePath, bytes, { contentType: "application/pdf", upsert: true });
              if (!upErr) {
                await supabase
                  .from("prescriptions")
                  .update({ pdf_storage_path: storagePath })
                  .eq("id", targetRxId);
              }
            }
          } catch {
            // Non-blocking: prescription itself is safely finalized
          }
        }

        if (profile) {
          await recordAuditLog({
            actorId: profile.id,
            actorRole: profile.role,
            actorName: profile.full_name,
            action: "PRESCRIPTION_FINALIZE",
            entityType: "prescription",
            entityId: targetRxId,
            summary: `Finalized prescription ${targetRxCode} for ${targetPatient.patient_code}`,
          });
        }
        notify("success", "Saved to Database & Dashboard", `${targetRxCode} saved for ${targetPatient.full_name}.`);
      } else {
        notify("success", "Draft saved", `${targetRxCode || "Prescription"} saved as draft.`);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["prescriptions-list"] }),
        queryClient.invalidateQueries({ queryKey: ["patients"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-recent-patients"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-recent-prescriptions"] }),
      ]);

      if (!id && targetRxId) {
        navigate(`/prescriptions/${targetRxId}`, { replace: true });
      }
      return { id: targetRxId!, code: targetRxCode, patient: targetPatient, preview: nextPreview };
    } catch (err) {
      notify("error", "Save failed", getErrorMessage(err));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const executePrint = async (overridePreview?: PrescriptionPreviewData, overrideRxId?: string, overrideStatus?: string) => {
    if (!window.smileCareAPI) {
      window.print();
      return;
    }
    setPrinting(true);
    try {
      const html = await buildPrescriptionPrintHtml(overridePreview ?? previewData);
      const res = await window.smileCareAPI.printHtml({
        html,
        printerName: selectedPrinter || undefined,
        silent: Boolean(selectedPrinter),
      });
      if (!res.success) {
        throw new Error(res.error || "Printing failed");
      }
      const targetId = overrideRxId ?? rxId;
      const targetStat = overrideStatus ?? status;
      if (targetId && targetStat === "finalized") {
        await supabase.rpc("log_prescription_print", { p_prescription_id: targetId });
      }
      notify("success", "Sent to printer", selectedPrinter ? `Printed on ${selectedPrinter}` : "Print job completed.");
    } catch (err) {
      notify("error", "Printer Error", getErrorMessage(err));
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!window.smileCareAPI) {
      notify("info", "Desktop feature", "Native PDF export runs inside the Smile Care desktop window.");
      return;
    }
    setPrinting(true);
    try {
      const html = await buildPrescriptionPrintHtml(previewData);
      const fileName = `${prescriptionCode || patient?.patient_code || walkInName.trim() || "SmileCare"}-Rx.pdf`;
      const res = await window.smileCareAPI.exportPdf({
        html,
        defaultFileName: fileName,
        saveDialog: true,
      });
      if (!res.success) throw new Error(res.error || "PDF export failed");
      if (!res.canceled && res.filePath) {
        notify("success", "PDF saved", `Saved to ${res.filePath}`);
      }
    } catch (err) {
      notify("error", "PDF Error", getErrorMessage(err));
    } finally {
      setPrinting(false);
    }
  };

  const handleDirectPrint = async () => {
    // If already finalized, print immediately
    if (status === "finalized") {
      await executePrint();
      return;
    }
    // If patient name & medicines exist on an unsaved/draft Rx, guide through Save & Print so it tracks on Dashboard & DB
    const trimmedName = (patient?.full_name ?? walkInName).trim();
    const validMeds = medicines.filter((m) => m.medicine_name.trim().length > 0);
    if (trimmedName && validMeds.length > 0) {
      setDoctorApprovedCheck(false);
      setPrintAfterFinalize(true);
      setReviewModalOpen(true);
      return;
    }
    await executePrint();
  };

  const handleSaveAsTemplate = async () => {
    if (!newTemplateName.trim() || medicines.length === 0) return;
    try {
      const { error } = await supabase.from("medicine_templates").insert({
        template_name: newTemplateName.trim(),
        doctor_id: currentDoctor?.id ?? null,
        items: medicines.map((m) => ({
          medicine_catalogue_id: m.medicine_catalogue_id,
          medicine_name: m.medicine_name,
          generic_name: m.generic_name,
          strength: m.strength,
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          quantity: m.quantity,
          route: m.route,
          food_timing: m.food_timing,
          instructions: m.instructions,
          additional_notes: m.additional_notes,
        })),
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["medicine-templates"] });
      setTemplateModalOpen(false);
      setNewTemplateName("");
      notify("success", "Template saved", "You can now reuse this medicine set in future prescriptions.");
    } catch (err) {
      notify("error", "Failed to save template", getErrorMessage(err));
    }
  };

  const handleAmendPrescription = async () => {
    if (!rxId || !amendReason.trim()) {
      notify("warning", "Reason required", "Enter the clinical reason for amending this finalized prescription.");
      return;
    }
    setSaving(true);
    try {
      const { data: newRxId, error } = await supabase.rpc("amend_prescription", {
        p_prescription_id: rxId,
        p_reason: amendReason.trim(),
      });
      if (error || !newRxId) throw error ?? new Error("Amendment failed");
      setAmendModalOpen(false);
      setAmendReason("");
      await queryClient.invalidateQueries({ queryKey: ["prescriptions-list"] });
      notify("success", "Amendment draft created", "Original record preserved as superseded.");
      navigate(`/prescriptions/${newRxId}`, { replace: true });
    } catch (err) {
      notify("error", "Amendment failed", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => navigate("/prescriptions")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900">
                {prescriptionCode ? `Prescription ${prescriptionCode}` : "New Prescription"}
              </h1>
              <Badge
                variant={
                  status === "finalized" ? "green" : status === "superseded" ? "slate" : "amber"
                }
              >
                {status.toUpperCase()}
              </Badge>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Lock className="h-3.5 w-3.5" /> Read-only clinical record
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {patient
                ? `${patient.full_name} (${patient.patient_code}) • ${patient.age_years ?? "—"} yrs • ${patient.gender}`
                : walkInName.trim()
                  ? `${walkInName.trim()} (Walk-in / New Patient)`
                  : "Enter patient name and today's date, or pick an existing patient"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Printer Selector */}
          {printers.length > 0 && (
            <Select
              className="h-9 w-52 text-xs"
              value={selectedPrinter}
              onChange={(e) => setSelectedPrinter(e.target.value)}
              title="Select Windows Printer"
            >
              <option value="">System Print Dialog</option>
              {printers.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.displayName} {p.isDefault ? "(Default)" : ""}
                </option>
              ))}
            </Select>
          )}

          <Button variant="outline" onClick={() => setFullPreviewOpen(true)}>
            <Eye className="h-4 w-4" />
            <span>A4 Preview</span>
          </Button>

          <Button variant="outline" disabled={printing} onClick={handleDownloadPdf}>
            <Download className="h-4 w-4" />
            <span>Export PDF</span>
          </Button>

          <Button variant="teal" disabled={printing} onClick={handleDirectPrint}>
            <Printer className="h-4 w-4" />
            <span>{printing ? "Printing..." : "Print A4"}</span>
          </Button>

          {!isLocked ? (
            <>
              <Button variant="outline" disabled={saving} onClick={() => savePrescriptionRecord(false)}>
                <Save className="h-4 w-4" />
                <span>Save Draft</span>
              </Button>
              <Button
                disabled={saving || (!patient && !walkInName.trim())}
                onClick={() => {
                  setDoctorApprovedCheck(false);
                  setPrintAfterFinalize(false);
                  setReviewModalOpen(true);
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Save &amp; Finalize</span>
              </Button>
            </>
          ) : (
            status === "finalized" && (
              <Button variant="outline" onClick={() => setAmendModalOpen(true)}>
                <FileEdit className="h-4 w-4" />
                <span>Amend / Correct</span>
              </Button>
            )
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT: Clinical & Medicines Editor */}
        <div className="space-y-4 xl:col-span-7">
          {/* Allergies Alert */}
          {allergies && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <span className="font-bold">Patient Allergies Alert: </span>
                <span className="font-medium">{allergies}</span>
              </div>
            </div>
          )}

          {/* Editor Tabs: Prescription (Name, Date & Medicines) vs Extra Patient Information */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setEditorTab("prescription")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  editorTab === "prescription"
                    ? "bg-medical-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Prescription (Name, Date &amp; Medicines)
              </button>
              <button
                type="button"
                onClick={() => setEditorTab("extra")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  editorTab === "extra"
                    ? "bg-medical-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Extra Patient Information
              </button>
            </div>
            {!isLocked && patient && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPatient(null);
                  setWalkInName("");
                  setAllergies("");
                }}
              >
                Clear / Walk-in Patient
              </Button>
            )}
          </div>

          {editorTab === "prescription" && (
            <Card>
              <CardHeader className="py-3">
                <CardTitle>Prescription Header Fields</CardTitle>
                {patient ? (
                  <Badge variant="teal">{patient.patient_code}</Badge>
                ) : walkInName.trim() ? (
                  <Badge variant="slate">New Walk-in</Badge>
                ) : null}
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="relative">
                  <Label required>Patient Name (पेशंटचे नाव)</Label>
                  <Input
                    disabled={isLocked}
                    autoFocus
                    value={patient ? patient.full_name : walkInName}
                    onFocus={() => setShowPatientHits(true)}
                    onBlur={() => setTimeout(() => setShowPatientHits(false), 180)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (patient) setPatient(null);
                      setWalkInName(val);
                      setShowPatientHits(true);
                    }}
                    placeholder="Type patient name (existing or new walk-in)..."
                  />
                  {!isLocked && !patient && showPatientHits && patientHits.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-xl">
                      <div className="bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-500">
                        Matching existing patients (click to link, or keep typing for new patient)
                      </div>
                      {patientHits.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setPatient(p);
                            setWalkInName(p.full_name);
                            setAllergies(p.known_allergies ?? "");
                            setShowPatientHits(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-medical-50"
                        >
                          <div>
                            <span className="font-mono font-bold text-medical-700 mr-2">
                              {p.patient_code}
                            </span>
                            <span className="font-semibold text-slate-900">{p.full_name}</span>
                            <span className="ml-2 text-slate-500">
                              • {p.mobile}
                            </span>
                          </div>
                          <Badge variant="teal">Link</Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <Label>Prescription Date (दिनांक)</Label>
                  <Input
                    disabled={isLocked}
                    type="date"
                    value={prescriptionDate ? prescriptionDate.slice(0, 10) : ""}
                    onChange={(e) => {
                      if (e.target.value) {
                        setPrescriptionDate(`${e.target.value}T09:00:00.000Z`);
                      }
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {editorTab === "extra" && (
            <Card>
              <CardHeader className="py-3">
                <CardTitle>Extra Patient &amp; Clinical Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {patient ? (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs md:grid-cols-4">
                    <div>
                      <span className="text-slate-500">Patient ID</span>
                      <p className="font-mono font-bold text-medical-700">{patient.patient_code}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Age / Gender</span>
                      <p className="font-semibold text-slate-900">
                        {patient.age_years ?? "—"} yrs • {patient.gender}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Mobile</span>
                      <p className="font-semibold text-slate-900">{patient.mobile}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Blood Group</span>
                      <p className="font-semibold text-slate-900">{patient.blood_group || "—"}</p>
                    </div>
                    {patient.existing_conditions && (
                      <div className="col-span-2 md:col-span-4">
                        <span className="text-slate-500">Existing Medical Conditions: </span>
                        <span className="font-medium text-slate-800">{patient.existing_conditions}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-3">
                    <div>
                      <Label>Mobile Number (Optional)</Label>
                      <Input
                        disabled={isLocked}
                        value={walkInMobile}
                        onChange={(e) => setWalkInMobile(e.target.value)}
                        placeholder="Optional mobile"
                      />
                    </div>
                    <div>
                      <Label>Age (Years)</Label>
                      <Input
                        disabled={isLocked}
                        type="number"
                        min={0}
                        max={150}
                        value={walkInAge}
                        onChange={(e) => setWalkInAge(e.target.value)}
                        placeholder="Optional"
                      />
                    </div>
                    <div>
                      <Label>Gender</Label>
                      <Select
                        disabled={isLocked}
                        value={walkInGender}
                        onChange={(e) =>
                          setWalkInGender(e.target.value as "Male" | "Female" | "Other")
                        }
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </Select>
                    </div>
                  </div>
                )}

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <Label>Consulting Doctor (Internal Record)</Label>
                        <Select
                          disabled={isLocked || (role === "doctor" && Boolean(loggedInDoctor))}
                          value={selectedDoctorId}
                          onChange={(e) => setSelectedDoctorId(e.target.value)}
                        >
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} ({d.qualification})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <Label>Weight</Label>
                        <Input
                          disabled={isLocked}
                          value={vitals.weight ?? ""}
                          onChange={(e) => setVitals((v) => ({ ...v, weight: e.target.value }))}
                          placeholder="e.g., 64 kg"
                        />
                      </div>
                      <div>
                        <Label>Blood Pressure (BP)</Label>
                        <Input
                          disabled={isLocked}
                          value={vitals.bp ?? ""}
                          onChange={(e) => setVitals((v) => ({ ...v, bp: e.target.value }))}
                          placeholder="e.g., 120/80 mmHg"
                        />
                      </div>
                      <div>
                        <Label>Pulse / Temp / SpO2</Label>
                        <Input
                          disabled={isLocked}
                          value={vitals.pulse ?? ""}
                          onChange={(e) => setVitals((v) => ({ ...v, pulse: e.target.value }))}
                          placeholder="e.g., 76 bpm"
                        />
                      </div>
                      <div>
                        <Label>Diagnosis</Label>
                        <Input
                          disabled={isLocked}
                          value={diagnosis}
                          onChange={(e) => setDiagnosis(e.target.value)}
                          placeholder="Doctor-verified diagnosis"
                        />
                      </div>
                      <div>
                        <Label>Symptoms / Chief Complaint</Label>
                        <Input
                          disabled={isLocked}
                          value={symptoms}
                          onChange={(e) => setSymptoms(e.target.value)}
                          placeholder="Symptoms & complaints"
                        />
                      </div>
                      <div>
                        <Label>Allergies</Label>
                        <Input
                          disabled={isLocked}
                          value={allergies}
                          onChange={(e) => setAllergies(e.target.value)}
                          placeholder="Known allergies"
                        />
                      </div>
                      <div>
                        <Label>Clinical Notes</Label>
                        <Input
                          disabled={isLocked}
                          value={clinicalNotes}
                          onChange={(e) => setClinicalNotes(e.target.value)}
                          placeholder="Clinical observations"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Medicines Section */}
              {editorTab === "prescription" && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle>℞ Medicines ({medicines.length})</CardTitle>
                  {!isLocked && (
                    <div className="flex flex-wrap items-center gap-2">
                      {templates.length > 0 && (
                        <Select
                          className="h-8 w-48 text-xs"
                          value=""
                          onChange={(e) => applyTemplate(e.target.value)}
                        >
                          <option value="">Apply Medicine Template...</option>
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.template_name} ({t.items.length})
                            </option>
                          ))}
                        </Select>
                      )}
                      {medicines.length > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setTemplateModalOpen(true)}
                          title="Save current medicines as reusable template"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          <span>Save Template</span>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        onClick={() =>
                          setMedicines((prev) => [...prev, emptyMedicine(prev.length + 1)])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Medicine</span>
                      </Button>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Medicine Catalogue Quick Search */}
                  {!isLocked && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                          className="h-8 bg-white pl-8 text-xs"
                          value={medSearch}
                          onChange={(e) => setMedSearch(e.target.value)}
                          placeholder="Search medicine catalogue to 1-click add (name, generic, category)..."
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {filteredCatalogue.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => addMedicineFromCatalogue(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-medical-200 bg-white px-2.5 py-1 text-[11px] font-medium text-medical-800 hover:bg-medical-50"
                          >
                            <Plus className="h-3 w-3 text-medical-600" />
                            <span>{item.medicine_name}</span>
                            {item.strength ? (
                              <span className="text-slate-400">({item.strength})</span>
                            ) : null}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Editable Medicine Rows */}
                  {medicines.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
                      No medicines added yet. Search the catalogue above or click <strong>Add Medicine</strong>.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {medicines.map((med, idx) => (
                        <div
                          key={med.id ?? idx}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                        >
                          <div className="mb-2.5 flex items-center justify-between">
                            <span className="text-xs font-bold text-medical-700">
                              Medicine #{idx + 1}
                            </span>
                            {!isLocked && (
                              <div className="flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={idx === 0}
                                  onClick={() => moveMedicine(idx, -1)}
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={idx === medicines.length - 1}
                                  onClick={() => moveMedicine(idx, 1)}
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => removeMedicine(idx)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                                </Button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                            <div className="col-span-2">
                              <Label required>Medicine Name</Label>
                              <Input
                                disabled={isLocked}
                                value={med.medicine_name}
                                onChange={(e) => updateMedicine(idx, { medicine_name: e.target.value })}
                                placeholder="e.g., Tab. Augmentin 625 Duo"
                              />
                            </div>
                            <div>
                              <Label>Generic Name</Label>
                              <Input
                                disabled={isLocked}
                                value={med.generic_name ?? ""}
                                onChange={(e) => updateMedicine(idx, { generic_name: e.target.value })}
                                placeholder="Optional"
                              />
                            </div>
                            <div>
                              <Label>Strength</Label>
                              <Input
                                disabled={isLocked}
                                value={med.strength ?? ""}
                                onChange={(e) => updateMedicine(idx, { strength: e.target.value })}
                                placeholder="e.g., 625 mg"
                              />
                            </div>

                            <div>
                              <Label>Dosage</Label>
                              <Input
                                disabled={isLocked}
                                value={med.dosage ?? ""}
                                onChange={(e) => updateMedicine(idx, { dosage: e.target.value })}
                                placeholder="1 Tab / 5 ml"
                              />
                            </div>
                            <div>
                              <Label>Frequency (editable)</Label>
                              <Input
                                disabled={isLocked}
                                list={`freq-list-${idx}`}
                                value={med.frequency ?? ""}
                                onChange={(e) => updateMedicine(idx, { frequency: e.target.value })}
                                placeholder="Twice daily (1-0-1)"
                              />
                              <datalist id={`freq-list-${idx}`}>
                                {FREQUENCY_SUGGESTIONS.map((f) => (
                                  <option key={f} value={f} />
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <Label>Duration (editable)</Label>
                              <Input
                                disabled={isLocked}
                                list={`dur-list-${idx}`}
                                value={med.duration ?? ""}
                                onChange={(e) => updateMedicine(idx, { duration: e.target.value })}
                                placeholder="5 days"
                              />
                              <datalist id={`dur-list-${idx}`}>
                                {DURATION_SUGGESTIONS.map((d) => (
                                  <option key={d} value={d} />
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <Label>Quantity</Label>
                              <Input
                                disabled={isLocked}
                                value={med.quantity ?? ""}
                                onChange={(e) => updateMedicine(idx, { quantity: e.target.value })}
                                placeholder="10 Tabs"
                              />
                            </div>

                            <div>
                              <Label>Route</Label>
                              <Input
                                disabled={isLocked}
                                list={`route-list-${idx}`}
                                value={med.route ?? ""}
                                onChange={(e) => updateMedicine(idx, { route: e.target.value })}
                              />
                              <datalist id={`route-list-${idx}`}>
                                {ROUTE_OPTIONS.map((r) => (
                                  <option key={r} value={r} />
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <Label>Food Timing</Label>
                              <Input
                                disabled={isLocked}
                                list={`food-list-${idx}`}
                                value={med.food_timing ?? ""}
                                onChange={(e) => updateMedicine(idx, { food_timing: e.target.value })}
                              />
                              <datalist id={`food-list-${idx}`}>
                                {FOOD_TIMING_OPTIONS.map((ft) => (
                                  <option key={ft} value={ft} />
                                ))}
                              </datalist>
                            </div>
                            <div className="col-span-2">
                              <Label>Instructions / Notes</Label>
                              <Input
                                disabled={isLocked}
                                value={med.instructions ?? ""}
                                onChange={(e) => updateMedicine(idx, { instructions: e.target.value })}
                                placeholder="Specific patient instructions..."
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              )}

              {/* Additional Instructions & Follow-up */}
              {editorTab === "prescription" && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle>Advice, Precautions &amp; Follow-up</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <Label>Diet Restrictions</Label>
                    <Textarea
                      disabled={isLocked}
                      value={dietRestrictions}
                      onChange={(e) => setDietRestrictions(e.target.value)}
                      placeholder="e.g., Soft diet for 48 hours; avoid hot & spicy food"
                    />
                  </div>
                  <div>
                    <Label>Precautions</Label>
                    <Textarea
                      disabled={isLocked}
                      value={precautions}
                      onChange={(e) => setPrecautions(e.target.value)}
                      placeholder="e.g., Do not spit forcefully or use a straw for 24 hrs"
                    />
                  </div>
                  <div>
                    <Label>General Advice</Label>
                    <Textarea
                      disabled={isLocked}
                      value={generalAdvice}
                      onChange={(e) => setGeneralAdvice(e.target.value)}
                      placeholder="e.g., Warm saline gargles twice daily after 24 hrs"
                    />
                  </div>
                  <div className="space-y-3">
                    <div>
                      <Label>Follow-up Date</Label>
                      <Input
                        disabled={isLocked}
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Additional Instructions</Label>
                      <Input
                        disabled={isLocked}
                        value={additionalInstructions}
                        onChange={(e) => setAdditionalInstructions(e.target.value)}
                        placeholder="Any other remarks..."
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
              )}

              {/* Bottom Completion Action Bar (after prescription details are completed) */}
              {!isLocked && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                  <span className="text-xs text-slate-500">
                    Save records patient &amp; prescription in database and updates Dashboard counts.
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      disabled={saving}
                      onClick={() => savePrescriptionRecord(false)}
                    >
                      <Save className="h-4 w-4" />
                      <span>Save Draft</span>
                    </Button>
                    <Button
                      variant="primary"
                      disabled={saving || (!patient && !walkInName.trim())}
                      onClick={() => {
                        setDoctorApprovedCheck(false);
                        setPrintAfterFinalize(false);
                        setReviewModalOpen(true);
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Save Prescription</span>
                    </Button>
                    <Button
                      variant="teal"
                      disabled={saving || printing || (!patient && !walkInName.trim())}
                      onClick={() => {
                        setDoctorApprovedCheck(false);
                        setPrintAfterFinalize(true);
                        setReviewModalOpen(true);
                      }}
                    >
                      <Printer className="h-4 w-4" />
                      <span>Save &amp; Print A4</span>
                    </Button>
                  </div>
                </div>
              )}
        </div>

        {/* RIGHT: Live A4 Reference Prescription Preview */}
        <div className="xl:col-span-5">
          <Card className="sticky top-2 overflow-hidden">
            <CardHeader className="bg-slate-50 py-2.5">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-clinicTeal-600" />
                <CardTitle>Live A4 Prescription Preview</CardTitle>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                {[0.56, 0.64, 0.78].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewZoom(z)}
                    className={`rounded px-2 py-0.5 font-medium ${
                      previewZoom === z ? "bg-medical-600 text-white" : "bg-white text-slate-600 border"
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </CardHeader>
            <div className="max-h-[calc(100vh-180px)] overflow-auto bg-slate-200/80 p-4">
              <div
                style={{
                  width: `${210 * previewZoom}mm`,
                  height: `${297 * previewZoom}mm`,
                  margin: "0 auto",
                }}
              >
                <div
                  style={{
                    transform: `scale(${previewZoom})`,
                    transformOrigin: "top left",
                  }}
                >
                  <PrescriptionDocument data={previewData} />
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Full-Scale Preview Modal */}
      <Modal
        open={fullPreviewOpen}
        onClose={() => setFullPreviewOpen(false)}
        title="Full A4 Prescription Preview"
        maxWidth="max-w-4xl"
      >
        <div className="overflow-auto bg-slate-100 p-4">
          <PrescriptionDocument data={previewData} />
        </div>
      </Modal>

      {/* Doctor Final Review & Approval Gate (Medical Safety Requirement) */}
      <Modal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Final Clinical Review & Doctor Approval"
        description="Once finalized, this prescription receives a permanent Rx ID and becomes immutable for clinical safety."
        maxWidth="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <p>
              <strong>Patient:</strong> {patient?.full_name ?? walkInName}{" "}
              ({patient?.patient_code ?? "New Walk-in — Auto ID assigned on save"})
            </p>
            <p>
              <strong>Doctor:</strong> {currentDoctor?.full_name} ({currentDoctor?.registration_number})
            </p>
            <p>
              <strong>Diagnosis:</strong> {diagnosis || "Not specified"}
            </p>
            <p>
              <strong>Allergies:</strong> {allergies || "None reported"}
            </p>
            <p>
              <strong>Medicines ({medicines.filter((m) => m.medicine_name.trim()).length}):</strong>
            </p>
            <ul className="list-disc pl-5 space-y-0.5">
              {medicines
                .filter((m) => m.medicine_name.trim())
                .map((m, i) => (
                  <li key={i}>
                    <strong>{m.medicine_name}</strong> — {m.dosage}, {m.frequency}, {m.duration} ({m.food_timing})
                  </li>
                ))}
            </ul>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-medical-200 bg-medical-50/70 p-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-medical-600"
              checked={doctorApprovedCheck}
              onChange={(e) => setDoctorApprovedCheck(e.target.checked)}
            />
            <span className="font-medium text-medical-950">
              I confirm that I have personally reviewed the patient's allergies, clinical notes, and every medicine dosage, frequency, and duration, and approve issuing this prescription.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={printing}
              onClick={async () => {
                setReviewModalOpen(false);
                await executePrint();
              }}
            >
              Print Without Saving
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setReviewModalOpen(false)}>
                Back to Edit
              </Button>
              <Button
                variant={printAfterFinalize ? "outline" : "primary"}
                disabled={!doctorApprovedCheck || saving}
                onClick={async () => {
                  const saved = await savePrescriptionRecord(true);
                  if (saved) setReviewModalOpen(false);
                }}
              >
                <Save className="h-4 w-4" />
                <span>{saving ? "Saving..." : "Approve & Save"}</span>
              </Button>
              <Button
                variant="teal"
                disabled={!doctorApprovedCheck || saving || printing}
                onClick={async () => {
                  const saved = await savePrescriptionRecord(true);
                  if (saved) {
                    setReviewModalOpen(false);
                    await executePrint(saved.preview, saved.id, "finalized");
                  }
                }}
              >
                <Printer className="h-4 w-4" />
                <span>{saving ? "Saving..." : "Save & Print A4"}</span>
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Save Medicine Template Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Save Medicine List as Template"
      >
        <div className="space-y-4">
          <div>
            <Label required>Template Name</Label>
            <Input
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="e.g., Standard Post-Extraction Protocol"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveAsTemplate}>Save Template</Button>
          </div>
        </div>
      </Modal>

      {/* Amend Finalized Prescription Modal */}
      <Modal
        open={amendModalOpen}
        onClose={() => setAmendModalOpen(false)}
        title="Amend Finalized Prescription"
        description="The existing prescription will be marked Superseded for audit compliance, and an editable draft copy will open."
      >
        <div className="space-y-4">
          <div>
            <Label required>Reason for Correction / Amendment</Label>
            <Textarea
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder="e.g., Updated antibiotic strength / added follow-up instruction"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAmendModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={handleAmendPrescription}>
              {saving ? "Creating Amendment..." : "Create Amended Draft"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
