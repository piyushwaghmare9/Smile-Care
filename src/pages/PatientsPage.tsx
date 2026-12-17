import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Edit,
  Eye,
  Filter,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/FormControls";
import { formatDisplayDate } from "@/lib/utils";
import type { Patient } from "@/types/database";

const PAGE_SIZE = 25;

export function PatientsPage() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = React.useState(searchParams.get("q") ?? "");
  const [debouncedQuery, setDebouncedQuery] = React.useState(searchParams.get("q") ?? "");
  const [genderFilter, setGenderFilter] = React.useState("ALL");
  const [bloodGroupFilter, setBloodGroupFilter] = React.useState("ALL");
  const [regDateFilter, setRegDateFilter] = React.useState("");
  const [page, setPage] = React.useState(0);

  React.useEffect(() => {
    const qParam = searchParams.get("q") ?? "";
    if (qParam !== searchInput) {
      setSearchInput(qParam);
      setDebouncedQuery(qParam);
      setPage(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(0);
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["patients", debouncedQuery, genderFilter, bloodGroupFilter, regDateFilter, page],
    queryFn: async () => {
      let query = supabase
        .from("patients")
        .select("*", { count: "exact" })
        .eq("is_active", true);

      if (debouncedQuery) {
        const clean = debouncedQuery.replace(/[,%()]/g, " ").trim();
        query = query.or(
          `full_name.ilike.%${clean}%,patient_code.ilike.%${clean}%,mobile.ilike.%${clean}%,alternate_mobile.ilike.%${clean}%`,
        );
      }

      if (genderFilter !== "ALL") {
        query = query.eq("gender", genderFilter);
      }
      if (bloodGroupFilter !== "ALL") {
        query = query.eq("blood_group", bloodGroupFilter);
      }
      if (regDateFilter) {
        query = query.eq("registration_date", regDateFilter);
      }

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const { data: rows, count, error: qErr } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to);

      if (qErr) throw qErr;
      return { rows: (rows ?? []) as Patient[], total: count ?? 0 };
    },
    placeholderData: (prev) => prev,
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = data?.rows ?? [];

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setGenderFilter("ALL");
    setBloodGroupFilter("ALL");
    setRegDateFilter("");
    setPage(0);
    setSearchParams({});
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-5 w-5 text-medical-600" />
            <span>Patient Directory</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Search and manage registered hospital patients ({total.toLocaleString()} total records)
          </p>
        </div>
        <Button onClick={() => navigate("/patients/new")}>
          <UserPlus className="h-4 w-4" />
          <span>Register New Patient</span>
        </Button>
      </div>

      {/* Search & Filters Card */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Patient Name, SC-2026-..., or Mobile Number"
              className="pl-9"
            />
          </div>
          <div className="md:col-span-2">
            <Select
              value={genderFilter}
              onChange={(e) => {
                setGenderFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="ALL">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select
              value={bloodGroupFilter}
              onChange={(e) => {
                setBloodGroupFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="ALL">All Blood Groups</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Input
              type="date"
              value={regDateFilter}
              onChange={(e) => {
                setRegDateFilter(e.target.value);
                setPage(0);
              }}
              title="Filter by Registration Date"
            />
          </div>
          <div className="flex items-center md:col-span-1">
            <Button variant="outline" className="w-full" onClick={handleResetFilters} title="Reset filters">
              <Filter className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {error ? (
          <div className="p-6 text-center text-sm text-rose-600">
            Failed to load patients: {error instanceof Error ? error.message : "Database error"}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Patient ID</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Age / Gender</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Allergies</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-500">
                      Loading patients from Supabase...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-500">
                      No patients matched your search criteria.
                    </td>
                  </tr>
                ) : (
                  rows.map((p) => (
                    <tr key={p.id} className="hover:bg-medical-50/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-medical-700">
                        {p.patient_code}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${p.id}`)}
                          className="font-semibold text-slate-900 hover:text-medical-700 text-left"
                        >
                          {p.full_name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {p.age_years !== null ? `${p.age_years} yrs` : "—"} • {p.gender}
                        {p.blood_group ? (
                          <Badge variant="rose" className="ml-2 text-[10px] px-1.5 py-0">
                            {p.blood_group}
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">{p.mobile}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{p.city || "—"}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.known_allergies ? (
                          <Badge variant="amber" className="max-w-[160px] truncate">
                            {p.known_allergies}
                          </Badge>
                        ) : (
                          <span className="text-slate-400">None reported</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDisplayDate(p.registration_date)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/patients/${p.id}`)}
                            title="View Medical History"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Profile</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/patients/${p.id}/edit`)}
                            title="Edit Patient Details"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          {(role === "doctor" || role === "admin") && (
                            <Button
                              size="sm"
                              variant="teal"
                              onClick={() => navigate(`/consultations?patientId=${p.id}`)}
                              title="Start Consultation"
                            >
                              <ClipboardPlus className="h-3.5 w-3.5" />
                              <span>Consult</span>
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Server-side Pagination Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          <div>
            Showing {rows.length > 0 ? page * PAGE_SIZE + 1 : 0} to{" "}
            {Math.min((page + 1) * PAGE_SIZE, total)} of {total.toLocaleString()} patients
            {isFetching && !isLoading ? " (refreshing...)" : ""}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </Button>
            <span className="font-medium">
              Page {page + 1} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
