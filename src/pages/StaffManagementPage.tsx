import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, KeyRound, Shield, UserCheck, UserCog, UserPlus, UserX } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatDisplayDateTime, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { AuditLog, Department, Profile, UserRole } from "@/types/database";

export function StaffManagementPage() {
  const { profile: currentProfile } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = React.useState<"users" | "departments" | "audit">("users");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [resetUser, setResetUser] = React.useState<Profile | null>(null);
  const [newPassword, setNewPassword] = React.useState("");

  // Create user form
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState<UserRole>("doctor");
  const [departmentId, setDepartmentId] = React.useState("");
  const [qualification, setQualification] = React.useState("");
  const [displayNameMr, setDisplayNameMr] = React.useState("");
  const [qualificationMr, setQualificationMr] = React.useState("");
  const [regNumber, setRegNumber] = React.useState("");
  const [designation, setDesignation] = React.useState("Front Desk & Registration");
  const [submitting, setSubmitting] = React.useState(false);

  // New department form
  const [deptName, setDeptName] = React.useState("");
  const [deptCode, setDeptCode] = React.useState("");

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["admin-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments-all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("departments").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as Department[];
    },
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["admin-audit-logs"],
    enabled: activeTab === "audit",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as AuditLog[];
    },
  });

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "create_user",
          full_name: fullName,
          email,
          phone,
          password,
          role,
          department_id: departmentId || null,
          qualification: role === "doctor" ? qualification : undefined,
          display_name_mr: role === "doctor" ? displayNameMr : undefined,
          qualification_mr: role === "doctor" ? qualificationMr : undefined,
          registration_number: role === "doctor" ? regNumber : undefined,
          designation: role === "staff" ? designation : undefined,
        },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? "Failed to create account");

      await queryClient.invalidateQueries({ queryKey: ["admin-profiles"] });
      await queryClient.invalidateQueries({ queryKey: ["doctors-directory"] });
      await queryClient.invalidateQueries({ queryKey: ["active-doctors"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });

      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setQualification("");
      setDisplayNameMr("");
      setQualificationMr("");
      setRegNumber("");
      notify("success", "Account provisioned", `${fullName} can now sign in as ${role}.`);
    } catch (err) {
      notify("error", "Provisioning failed", getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (target: Profile) => {
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "set_user_status",
          user_id: target.id,
          is_active: !target.is_active,
        },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? "Status change failed");
      await queryClient.invalidateQueries({ queryKey: ["admin-profiles"] });
      await queryClient.invalidateQueries({ queryKey: ["doctors-directory"] });
      notify(
        "success",
        target.is_active ? "Account deactivated" : "Account activated",
        target.full_name,
      );
    } catch (err) {
      notify("error", "Action failed", getErrorMessage(err));
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "reset_password",
          user_id: resetUser.id,
          new_password: newPassword,
        },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? "Password reset failed");
      setResetUser(null);
      setNewPassword("");
      notify("success", "Password updated", `Password reset for ${resetUser.full_name}.`);
    } catch (err) {
      notify("error", "Reset failed", getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    const { error } = await supabase.from("departments").insert({
      name: deptName.trim(),
      code: deptCode.trim() || null,
    });
    if (error) {
      notify("error", "Failed to add department", error.message);
      return;
    }
    setDeptName("");
    setDeptCode("");
    await queryClient.invalidateQueries({ queryKey: ["departments-all"] });
    await queryClient.invalidateQueries({ queryKey: ["departments"] });
    notify("success", "Department added");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <UserCog className="h-5 w-5 text-medical-600" />
            <span>Staff, Doctors &amp; Access Administration</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Provision doctor and staff accounts, control activation status, manage departments, and inspect audit trails.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" />
          <span>Create Account</span>
        </Button>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {[
          { id: "users", label: `Accounts (${profiles.length})` },
          { id: "departments", label: `Departments (${departments.length})` },
          { id: "audit", label: "System Audit Logs" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === t.id ? "bg-medical-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "users" && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Sign-in</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Loading user accounts...
                  </td>
                </tr>
              ) : (
                profiles.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {p.full_name}
                      {p.id === currentProfile?.id && (
                        <span className="ml-1.5 text-[10px] text-medical-600">(You)</span>
                      )}
                      {p.phone && <div className="text-[11px] font-normal text-slate-500">{p.phone}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.email}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={p.role === "admin" ? "blue" : p.role === "doctor" ? "teal" : "slate"}
                        className="capitalize"
                      >
                        {p.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={p.is_active ? "green" : "rose"}>
                        {p.is_active ? "Active" : "Deactivated"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {p.last_login_at ? formatDisplayDateTime(p.last_login_at) : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResetUser(p);
                            setNewPassword("");
                          }}
                          title="Reset Password"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </Button>
                        {p.id !== currentProfile?.id && (
                          <Button
                            size="sm"
                            variant={p.is_active ? "outline" : "teal"}
                            onClick={() => handleToggleStatus(p)}
                          >
                            {p.is_active ? (
                              <>
                                <UserX className="h-3.5 w-3.5 text-rose-600" />
                                <span>Deactivate</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Activate</span>
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {activeTab === "departments" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{d.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{d.code || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={d.is_active ? "green" : "slate"}>
                        {d.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-medical-600" />
                <span>Add Department</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddDepartment} className="space-y-3">
                <div>
                  <Label required>Department Name</Label>
                  <Input
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g., Implantology"
                  />
                </div>
                <div>
                  <Label>Short Code</Label>
                  <Input
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    placeholder="e.g., IMPLANT"
                  />
                </div>
                <Button type="submit" className="w-full">
                  Add Department
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "audit" && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700">
            <Shield className="h-4 w-4 text-medical-600" />
            <span>Immutable Security &amp; Clinical Audit Trail (Latest 100 events)</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                    {formatDisplayDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    {log.actor_name || "System"}{" "}
                    {log.actor_role && (
                      <span className="text-[10px] uppercase text-slate-400">({log.actor_role})</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant="blue" className="font-mono text-[10px]">
                      {log.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Create Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision Hospital User Account"
        description="Accounts are created securely via the Supabase Admin Edge Function."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Role</Label>
              <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                <option value="doctor">Doctor</option>
                <option value="staff">Hospital Staff</option>
                <option value="admin">Administrator</option>
              </Select>
            </div>
            <div>
              <Label>Department</Label>
              <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">None / General</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="col-span-2">
              <Label required>Full Name</Label>
              <Input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={role === "doctor" ? "Dr. Sunil U. Naranwar" : "Staff Full Name"}
              />
            </div>

            <div>
              <Label required>Login Email</Label>
              <Input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="user@smilecare.in"
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile" />
            </div>

            <div className="col-span-2">
              <Label required>Initial Password (min 8 characters)</Label>
              <Input
                required
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {role === "doctor" && (
              <>
                <div>
                  <Label required>Qualification</Label>
                  <Input
                    required
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="BDS / MDS Dental Surgeon"
                  />
                </div>
                <div>
                  <Label required>Medical Reg. Number</Label>
                  <Input
                    required
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    placeholder="e.g., A-12345"
                  />
                </div>
                <div>
                  <Label>Marathi Name (Prescription Header)</Label>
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
              </>
            )}

            {role === "staff" && (
              <div className="col-span-2">
                <Label>Designation</Label>
                <Input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Front Desk & Registration"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Account"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Password Reset Modal */}
      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title={`Reset Password — ${resetUser?.full_name}`}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <Label required>New Password (min 8 characters)</Label>
            <Input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetUser(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Updating..." : "Reset Password"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
