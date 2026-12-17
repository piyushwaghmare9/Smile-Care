import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Save, UserPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { recordAuditLog } from "@/lib/audit";
import { calculateAgeFromDob, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { DuplicatePatientMatch, Patient } from "@/types/database";

const patientSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  date_of_birth: z.string().optional().nullable(),
  age_years: z
    .union([z.coerce.number().int().min(0).max(150), z.literal("")])
    .optional()
    .nullable(),
  gender: z.enum(["Male", "Female", "Other"]),
  mobile: z.string().trim().min(10, "Valid mobile number is required (at least 10 digits)").max(15),
  alternate_mobile: z.string().trim().max(15).optional().nullable(),
  address: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  pin_code: z.string().trim().max(10).optional().nullable(),
  emergency_contact_name: z.string().trim().optional().nullable(),
  emergency_contact_phone: z.string().trim().max(15).optional().nullable(),
  blood_group: z.string().optional().nullable(),
  known_allergies: z.string().trim().optional().nullable(),
  existing_conditions: z.string().trim().optional().nullable(),
  registration_date: z.string().min(1, "Registration date is required"),
});

type PatientFormValues = z.infer<typeof patientSchema>;

export function AddEditPatientPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { profile, isOnline, dbHealthy } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [existingCode, setExistingCode] = React.useState<string>("");
  const [duplicateMatches, setDuplicateMatches] = React.useState<DuplicatePatientMatch[]>([]);
  const [pendingSubmitData, setPendingSubmitData] = React.useState<PatientFormValues | null>(null);
  const [saving, setSaving] = React.useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<PatientFormValues>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      gender: "Male",
      state: "Maharashtra",
      registration_date: todayIso,
    },
  });

  const dobValue = watch("date_of_birth");

  React.useEffect(() => {
    if (dobValue) {
      const calc = calculateAgeFromDob(dobValue);
      if (calc !== null) {
        setValue("age_years", calc);
      }
    }
  }, [dobValue, setValue]);

  React.useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase.from("patients").select("*").eq("id", id).single();
      if (!active) return;
      if (error || !data) {
        notify("error", "Patient not found", error?.message);
        navigate("/patients");
        return;
      }
      const p = data as Patient;
      setExistingCode(p.patient_code);
      reset({
        full_name: p.full_name,
        date_of_birth: p.date_of_birth ?? "",
        age_years: p.age_years ?? "",
        gender: p.gender,
        mobile: p.mobile,
        alternate_mobile: p.alternate_mobile ?? "",
        address: p.address ?? "",
        city: p.city ?? "",
        state: p.state ?? "Maharashtra",
        pin_code: p.pin_code ?? "",
        emergency_contact_name: p.emergency_contact_name ?? "",
        emergency_contact_phone: p.emergency_contact_phone ?? "",
        blood_group: p.blood_group ?? "",
        known_allergies: p.known_allergies ?? "",
        existing_conditions: p.existing_conditions ?? "",
        registration_date: p.registration_date,
      });
      setLoadingExisting(false);
    })();
    return () => {
      active = false;
    };
  }, [id, navigate, notify, reset]);

  const persistPatient = async (values: PatientFormValues) => {
    if (!isOnline || !dbHealthy) {
      notify("warning", "Offline", "Cannot save patient while disconnected from Supabase Cloud.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: values.full_name.trim(),
        date_of_birth: values.date_of_birth || null,
        age_years: values.age_years === "" || values.age_years === undefined ? null : Number(values.age_years),
        gender: values.gender,
        mobile: values.mobile.trim(),
        alternate_mobile: values.alternate_mobile?.trim() || null,
        address: values.address?.trim() || null,
        city: values.city?.trim() || null,
        state: values.state?.trim() || null,
        pin_code: values.pin_code?.trim() || null,
        emergency_contact_name: values.emergency_contact_name?.trim() || null,
        emergency_contact_phone: values.emergency_contact_phone?.trim() || null,
        blood_group: values.blood_group || null,
        known_allergies: values.known_allergies?.trim() || null,
        existing_conditions: values.existing_conditions?.trim() || null,
        registration_date: values.registration_date,
      };

      if (isEdit && id) {
        const { error } = await supabase.from("patients").update(payload).eq("id", id);
        if (error) throw error;

        if (profile) {
          await recordAuditLog({
            actorId: profile.id,
            actorRole: profile.role,
            actorName: profile.full_name,
            action: "PATIENT_UPDATE",
            entityType: "patient",
            entityId: id,
            summary: `Updated patient ${existingCode} (${payload.full_name})`,
          });
        }
        await queryClient.invalidateQueries({ queryKey: ["patients"] });
        notify("success", "Patient updated", `${payload.full_name} has been updated.`);
        navigate(`/patients/${id}`);
      } else {
        const { data: created, error } = await supabase
          .from("patients")
          .insert({
            ...payload,
            patient_code: "", // Trigger generates SC-YYYY-000001 safely
            created_by: profile?.id ?? null,
          })
          .select("*")
          .single();

        if (error || !created) throw error ?? new Error("Insert failed");

        const createdPatient = created as Patient;
        if (profile) {
          await recordAuditLog({
            actorId: profile.id,
            actorRole: profile.role,
            actorName: profile.full_name,
            action: "PATIENT_CREATE",
            entityType: "patient",
            entityId: createdPatient.id,
            summary: `Registered patient ${createdPatient.patient_code} (${createdPatient.full_name})`,
          });
        }
        await queryClient.invalidateQueries({ queryKey: ["patients"] });
        await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
        notify(
          "success",
          "Patient registered",
          `Assigned ID ${createdPatient.patient_code} to ${createdPatient.full_name}.`,
        );
        navigate(`/patients/${createdPatient.id}`);
      }
    } catch (err) {
      notify("error", "Save failed", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = async (values: PatientFormValues) => {
    if (isEdit) {
      await persistPatient(values);
      return;
    }

    // Check potential duplicates before creating a new patient
    setSaving(true);
    try {
      const { data: matches, error } = await supabase.rpc("find_duplicate_patients", {
        p_full_name: values.full_name.trim(),
        p_mobile: values.mobile.trim(),
        p_dob: values.date_of_birth || null,
      });

      if (!error && Array.isArray(matches) && matches.length > 0) {
        setDuplicateMatches(matches as DuplicatePatientMatch[]);
        setPendingSubmitData(values);
        setSaving(false);
        return;
      }
    } catch {
      // Proceed if RPC unavailable, though online check handles connectivity
    }
    setSaving(false);
    await persistPatient(values);
  };

  if (loadingExisting) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading patient record...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isEdit ? `Edit Patient (${existingCode})` : "New Patient Registration"}
            </h1>
            <p className="text-xs text-slate-500">
              {isEdit
                ? "Update patient demographic or medical alert details."
                : "Patient ID (SC-YYYY-XXXXXX) is automatically generated by the database."}
            </p>
          </div>
        </div>
        {!isEdit && (
          <div className="rounded-lg border border-medical-200 bg-medical-50 px-3 py-1.5 text-xs font-semibold text-medical-700">
            Auto ID: SC-{new Date().getFullYear()}-XXXXXX
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Personal &amp; Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <Label required>Full Name</Label>
              <Input {...register("full_name")} placeholder="e.g., Rajesh Kulkarni" />
              {errors.full_name && (
                <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>
              )}
            </div>
            <div>
              <Label required>Registration Date</Label>
              <Input type="date" {...register("registration_date")} />
            </div>

            <div>
              <Label>Date of Birth</Label>
              <Input type="date" {...register("date_of_birth")} />
            </div>
            <div>
              <Label>Age (Years)</Label>
              <Input type="number" min={0} max={150} {...register("age_years")} placeholder="Auto from DOB" />
            </div>
            <div>
              <Label required>Gender</Label>
              <Select {...register("gender")}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </div>

            <div>
              <Label required>Mobile Number</Label>
              <Input {...register("mobile")} placeholder="10-digit mobile number" />
              {errors.mobile && (
                <p className="mt-1 text-xs text-rose-600">{errors.mobile.message}</p>
              )}
            </div>
            <div>
              <Label>Alternate Mobile Number</Label>
              <Input {...register("alternate_mobile")} placeholder="Optional" />
            </div>
            <div>
              <Label>Blood Group</Label>
              <Select {...register("blood_group")}>
                <option value="">Not specified</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Address &amp; Emergency Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-3">
              <Label>Street / Locality Address</Label>
              <Input {...register("address")} placeholder="House / Flat / Road / Landmark" />
            </div>
            <div>
              <Label>City / Taluka</Label>
              <Input {...register("city")} placeholder="e.g., Sangola" />
            </div>
            <div>
              <Label>State</Label>
              <Input {...register("state")} placeholder="Maharashtra" />
            </div>
            <div>
              <Label>PIN Code</Label>
              <Input {...register("pin_code")} placeholder="413307" />
            </div>
            <div className="md:col-span-2">
              <Label>Emergency Contact Name</Label>
              <Input {...register("emergency_contact_name")} placeholder="Relative / Guardian name" />
            </div>
            <div>
              <Label>Emergency Contact Phone</Label>
              <Input {...register("emergency_contact_phone")} placeholder="Emergency mobile" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Medical Alerts &amp; Baseline History</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label>Known Allergies</Label>
              <Textarea
                {...register("known_allergies")}
                placeholder="e.g., Penicillin, Sulfa drugs, Lignocaine, Latex (or None)"
              />
            </div>
            <div>
              <Label>Existing Medical Conditions</Label>
              <Textarea
                {...register("existing_conditions")}
                placeholder="e.g., Diabetes Mellitus, Hypertension, Cardiac History, Anticoagulants"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={saving}>
            {isEdit ? <Save className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            <span>{saving ? "Saving..." : isEdit ? "Update Patient Record" : "Register Patient"}</span>
          </Button>
        </div>
      </form>

      {/* Duplicate Verification Modal */}
      <Modal
        open={duplicateMatches.length > 0}
        onClose={() => {
          setDuplicateMatches([]);
          setPendingSubmitData(null);
        }}
        title="Possible Duplicate Patient Found"
        description="Verify if this patient is already registered before creating a new Patient ID. Records are never auto-merged."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Matching patient records were found in Smile Care. Open an existing record if it is the same person, or confirm creating a separate patient record.
            </span>
          </div>

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {duplicateMatches.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-4 p-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-medical-700">{m.patient_code}</span>
                    <span className="text-sm font-semibold text-slate-900">{m.full_name}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Mobile: {m.mobile} • {m.age_years ?? "—"} yrs • {m.gender} • {m.city || "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-amber-700">{m.match_reason}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/patients/${m.id}`)}
                >
                  Open Existing
                </Button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setDuplicateMatches([]);
                setPendingSubmitData(null);
              }}
            >
              Review Form
            </Button>
            <Button
              variant="primary"
              disabled={saving}
              onClick={async () => {
                const dataToSave = pendingSubmitData;
                setDuplicateMatches([]);
                setPendingSubmitData(null);
                if (dataToSave) await persistPatient(dataToSave);
              }}
            >
              Confirm: Register New Separate Patient
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
