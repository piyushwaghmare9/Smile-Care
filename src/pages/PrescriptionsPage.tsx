import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, FileText, Printer, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatDisplayDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/FormControls";
import type { Doctor, Patient, Prescription } from "@/types/database";

type PrescriptionRow = Prescription & {
  patients?: Pick<Patient, "id" | "patient_code" | "full_name" | "mobile">;
  doctors?: Pick<Doctor, "id" | "full_name">;
};

export function PrescriptionsPage() {
  const navigate = useNavigate();
  const { doctor: loggedInDoctor, role } = useAuth();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [doctorFilter, setDoctorFilter] = React.useState("ALL");

  const { data: doctors = [] } = useQuery({
    queryKey: ["active-doctors"],
    queryFn: async () => {
      const { data } = await supabase.from("doctors").select("id, full_name").eq("is_active", true).order("full_name");
      return (data ?? []) as Pick<Doctor, "id" | "full_name">[];
    },
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["prescriptions-list", statusFilter, doctorFilter, search],
    queryFn: async () => {
      let q = supabase
        .from("prescriptions")
        .select("*, patients(id, patient_code, full_name, mobile), doctors(id, full_name)")
        .order("prescription_date", { ascending: false })
        .limit(100);

      if (statusFilter !== "ALL") q = q.eq("status", statusFilter);
      if (doctorFilter !== "ALL") q = q.eq("doctor_id", doctorFilter);
      if (search.trim()) {
        const clean = search.replace(/[,%()]/g, " ").trim();
        q = q.or(`prescription_code.ilike.%${clean}%,diagnosis.ilike.%${clean}%`);
      }

      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as PrescriptionRow[];
    },
  });

  const filteredRows = React.useMemo(() => {
    if (!search.trim()) return rows;
    const s = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        r.prescription_code.toLowerCase().includes(s) ||
        (r.diagnosis ?? "").toLowerCase().includes(s) ||
        (r.patients?.full_name ?? "").toLowerCase().includes(s) ||
        (r.patients?.patient_code ?? "").toLowerCase().includes(s) ||
        (r.patients?.mobile ?? "").includes(s),
    );
  }, [rows, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="h-5 w-5 text-medical-600" />
            <span>Prescriptions</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Create, review, print, and track finalized A4 prescriptions.
          </p>
        </div>
        {(role === "doctor" || role === "admin") && (
          <Button onClick={() => navigate("/prescriptions/new")}>
            <FilePlus2 className="h-4 w-4" />
            <span>New Prescription</span>
          </Button>
        )}
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Rx ID (RX-...), Patient Name, Patient ID, Mobile, or Diagnosis..."
            />
          </div>
          <div className="md:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="finalized">Finalized</option>
              <option value="superseded">Superseded (Amended)</option>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)}>
              <option value="ALL">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} {loggedInDoctor?.id === d.id ? "(You)" : ""}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <th className="px-4 py-3">Rx ID</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Diagnosis</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Prints</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  Loading prescriptions...
                </td>
              </tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  No prescriptions found.
                </td>
              </tr>
            ) : (
              filteredRows.map((rx) => (
                <tr key={rx.id} className="hover:bg-medical-50/40">
                  <td className="px-4 py-3 font-mono font-bold text-medical-700">
                    {rx.prescription_code}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {rx.patients?.full_name ?? rx.patient_snapshot?.full_name ?? "—"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {rx.patients?.patient_code ?? rx.patient_snapshot?.patient_code} •{" "}
                      {rx.patients?.mobile ?? rx.patient_snapshot?.mobile}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {rx.doctors?.full_name ?? rx.doctor_snapshot?.full_name ?? "—"}
                  </td>
                  <td className="px-4 py-3 max-w-[200px] truncate text-slate-700">
                    {rx.diagnosis || "—"}
                  </td>
                  <td className="px-4 py-3">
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
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatDisplayDateTime(rx.prescription_date)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-600">{rx.print_count}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/prescriptions/${rx.id}`)}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>{rx.status === "draft" ? "Edit / Preview" : "View / Print"}</span>
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
