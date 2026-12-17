import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Download } from "lucide-react";
import { subDays, format } from "date-fns";
import { supabase } from "@/lib/supabase";
import { formatDisplayDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/FormControls";
import type { Doctor } from "@/types/database";

interface ReportsSummary {
  newPatients: number;
  consultations: number;
  prescriptions: number;
  appointmentsByStatus: Array<{ status: string; total: number }>;
  doctorBreakdown: Array<{
    doctor_id: string;
    doctor_name: string;
    consultations: number;
    prescriptions: number;
  }>;
  dailySeries: Array<{
    day: string;
    patients: number;
    consultations: number;
    prescriptions: number;
  }>;
}

export function ReportsPage() {
  const [dateFrom, setDateFrom] = React.useState(format(subDays(new Date(), 29), "yyyy-MM-dd"));
  const [dateTo, setDateTo] = React.useState(format(new Date(), "yyyy-MM-dd"));
  const [doctorId, setDoctorId] = React.useState("");

  const { data: doctors = [] } = useQuery({
    queryKey: ["active-doctors"],
    queryFn: async () => {
      const { data } = await supabase.from("doctors").select("id, full_name").eq("is_active", true).order("full_name");
      return (data ?? []) as Pick<Doctor, "id" | "full_name">[];
    },
  });

  const { data: report, isLoading } = useQuery({
    queryKey: ["reports-summary", dateFrom, dateTo, doctorId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_reports_summary", {
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_doctor_id: doctorId || null,
      });
      if (error) throw error;
      return data as ReportsSummary;
    },
  });

  const handleExportCsv = () => {
    if (!report) return;
    const header = "Date,New Patients,Consultations,Finalized Prescriptions\n";
    const rows = report.dailySeries
      .map((d) => `${d.day},${d.patients},${d.consultations},${d.prescriptions}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SmileCare-Report-${dateFrom}-to-${dateTo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-medical-600" />
            <span>Hospital Reports &amp; Analytics</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily, monthly, and doctor-wise patient, consultation, appointment, and prescription reports.
          </p>
        </div>
        <Button variant="outline" onClick={handleExportCsv} disabled={!report}>
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <Label>From Date</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label>To Date</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <Label>Doctor Filter</Label>
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const today = format(new Date(), "yyyy-MM-dd");
                setDateFrom(today);
                setDateTo(today);
              }}
            >
              Today
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setDateFrom(format(subDays(new Date(), 29), "yyyy-MM-dd"));
                setDateTo(format(new Date(), "yyyy-MM-dd"));
              }}
            >
              Last 30 Days
            </Button>
          </div>
        </div>
      </Card>

      {isLoading || !report ? (
        <div className="py-12 text-center text-xs text-slate-500">Generating report from Supabase...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">New Patient Registrations</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{report.newPatients}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Consultations Completed / Draft</p>
              <p className="mt-1 text-2xl font-bold text-medical-700">{report.consultations}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Finalized Prescriptions</p>
              <p className="mt-1 text-2xl font-bold text-clinicTeal-600">{report.prescriptions}</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Doctor-wise Activity</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                      <th className="px-4 py-2.5">Doctor</th>
                      <th className="px-4 py-2.5 text-right">Consultations</th>
                      <th className="px-4 py-2.5 text-right">Prescriptions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.doctorBreakdown.map((d) => (
                      <tr key={d.doctor_id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{d.doctor_name}</td>
                        <td className="px-4 py-2.5 text-right">{d.consultations}</td>
                        <td className="px-4 py-2.5 text-right">{d.prescriptions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Appointment Status Summary</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {report.appointmentsByStatus.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">No appointments in selected range.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.appointmentsByStatus.map((a) => (
                        <tr key={a.status}>
                          <td className="px-4 py-2.5 font-medium text-slate-800">{a.status}</td>
                          <td className="px-4 py-2.5 text-right font-semibold">{a.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Daily Breakdown</CardTitle>
            </CardHeader>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-right">New Patients</th>
                    <th className="px-4 py-2.5 text-right">Consultations</th>
                    <th className="px-4 py-2.5 text-right">Prescriptions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...report.dailySeries].reverse().map((row) => (
                    <tr key={row.day}>
                      <td className="px-4 py-2 font-medium">{formatDisplayDate(row.day)}</td>
                      <td className="px-4 py-2 text-right">{row.patients}</td>
                      <td className="px-4 py-2 text-right">{row.consultations}</td>
                      <td className="px-4 py-2 text-right">{row.prescriptions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
