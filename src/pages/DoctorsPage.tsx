import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Stethoscope } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { Department, Doctor } from "@/types/database";

export function DoctorsPage() {
  const { role } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [editing, setEditing] = React.useState<Doctor | null>(null);
  const [fullName, setFullName] = React.useState("");
  const [displayNameMr, setDisplayNameMr] = React.useState("");
  const [qualification, setQualification] = React.useState("");
  const [qualificationMr, setQualificationMr] = React.useState("");
  const [regNumber, setRegNumber] = React.useState("");
  const [specialization, setSpecialization] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const { data: doctors = [], isLoading } = useQuery({
    queryKey: ["doctors-directory"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doctors")
        .select("*, departments(name)")
        .order("full_name");
      if (error) throw error;
      return (data ?? []) as Doctor[];
    },
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: async () => {
      const { data } = await supabase.from("departments").select("*").eq("is_active", true).order("name");
      return (data ?? []) as Department[];
    },
  });

  const openEdit = (d: Doctor) => {
    setEditing(d);
    setFullName(d.full_name);
    setDisplayNameMr(d.display_name_mr ?? "");
    setQualification(d.qualification);
    setQualificationMr(d.qualification_mr ?? "");
    setRegNumber(d.registration_number);
    setSpecialization(d.specialization ?? "");
    setDepartmentId(d.department_id ?? "");
    setPhone(d.phone ?? "");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("doctors")
        .update({
          full_name: fullName.trim(),
          display_name_mr: displayNameMr.trim() || null,
          qualification: qualification.trim(),
          qualification_mr: qualificationMr.trim() || null,
          registration_number: regNumber.trim(),
          specialization: specialization.trim() || null,
          department_id: departmentId || null,
          phone: phone.trim() || null,
        })
        .eq("id", editing.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["doctors-directory"] });
      await queryClient.invalidateQueries({ queryKey: ["active-doctors"] });
      setEditing(null);
      notify("success", "Doctor profile updated");
    } catch (err) {
      notify("error", "Update failed", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Stethoscope className="h-5 w-5 text-medical-600" />
          <span>Doctors Directory</span>
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Authorized hospital doctors, qualifications, Marathi letterhead names, and medical registration numbers.
        </p>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
              <th className="px-4 py-3">Doctor Name</th>
              <th className="px-4 py-3">Marathi Letterhead Name</th>
              <th className="px-4 py-3">Qualification</th>
              <th className="px-4 py-3">Reg. No.</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Status</th>
              {role === "admin" && <th className="px-4 py-3 text-right">Edit</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  Loading doctors...
                </td>
              </tr>
            ) : doctors.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No doctors provisioned yet. Administrators can add doctor accounts under Staff Management.
                </td>
              </tr>
            ) : (
              doctors.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {d.full_name}
                    <div className="text-[11px] font-normal text-slate-500">{d.email || d.phone || ""}</div>
                  </td>
                  <td className="px-4 py-3 font-devanagari text-slate-700">
                    {d.display_name_mr || "—"}
                    {d.qualification_mr && (
                      <div className="text-[11px] text-slate-500">{d.qualification_mr}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{d.qualification}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-medical-700">
                    {d.registration_number}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{d.departments?.name || "—"}</td>
                  <td className="px-4 py-3">
                    <Badge variant={d.is_active ? "green" : "rose"}>
                      {d.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  {role === "admin" && (
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(d)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Doctor Details">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label required>Full Name (English)</Label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label>Marathi Display Name (Letterhead)</Label>
              <Input
                value={displayNameMr}
                onChange={(e) => setDisplayNameMr(e.target.value)}
                placeholder="डॉ. सुनिल उ. नारनवर"
              />
            </div>
            <div>
              <Label>Marathi Qualification</Label>
              <Input
                value={qualificationMr}
                onChange={(e) => setQualificationMr(e.target.value)}
                placeholder="डेंटल सर्जन"
              />
            </div>
            <div>
              <Label required>Qualification</Label>
              <Input required value={qualification} onChange={(e) => setQualification(e.target.value)} />
            </div>
            <div>
              <Label required>Medical Reg. Number</Label>
              <Input required value={regNumber} onChange={(e) => setRegNumber(e.target.value)} />
            </div>
            <div>
              <Label>Department</Label>
              <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Unassigned</option>
                {departments.map((dep) => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="col-span-2">
              <Label>Specialization</Label>
              <Input value={specialization} onChange={(e) => setSpecialization(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Update Doctor"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
