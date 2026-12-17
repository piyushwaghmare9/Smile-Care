import * as React from "react";
import { Lock, Mail, ShieldAlert, ShieldCheck, UserPlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { DesktopTitleBar } from "@/components/layout/DesktopTitleBar";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/FormControls";

export function LoginPage() {
  const { signIn, authError, isOnline, dbHealthy } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [bootstrapNeeded, setBootstrapNeeded] = React.useState(false);
  const [checkingBootstrap, setCheckingBootstrap] = React.useState(true);
  const [adminName, setAdminName] = React.useState("");
  const [adminEmail, setAdminEmail] = React.useState("");
  const [adminPhone, setAdminPhone] = React.useState("");
  const [adminPassword, setAdminPassword] = React.useState("");
  const [bootstrapSuccess, setBootstrapSuccess] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function checkSetup() {
      try {
        const { data, error } = await supabase.functions.invoke("admin-users", {
          body: { action: "check_bootstrap_needed" },
        });
        if (active && !error && data?.needed) {
          setBootstrapNeeded(true);
        }
      } catch {
        // Ignore if offline
      } finally {
        if (active) setCheckingBootstrap(false);
      }
    }
    checkSetup();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const res = await signIn(email, password);
    setSubmitting(false);
    if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "bootstrap_first_admin",
          full_name: adminName,
          email: adminEmail,
          phone: adminPhone,
          password: adminPassword,
        },
      });
      if (error || data?.error) {
        setErrorMsg(data?.error ?? error?.message ?? "Failed to create administrator");
        return;
      }
      setBootstrapNeeded(false);
      setBootstrapSuccess("Administrator account created. Sign in below.");
      setEmail(adminEmail);
      setPassword(adminPassword);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 select-none">
      <DesktopTitleBar subtitle="Operator Authentication" />

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          {/* Desktop Application Header Banner */}
          <div className="flex items-center gap-3.5 bg-gradient-to-r from-medical-800 to-clinicTeal-600 px-6 py-5 text-white">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15">
              <svg className="h-6 w-6 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M7 3C4.5 3 3 5 3 7.5c0 2.1.7 3.7 1.3 5.5.6 1.8 1.2 4.3 1.7 6.3.3 1.1 1.4 1.7 2.4 1.4.8-.2 1.3-.9 1.5-1.8l.7-3.4c.2-.9.9-1.5 1.4-1.5s1.2.6 1.4 1.5l.7 3.4c.2.9.7 1.6 1.5 1.8 1 .3 2.1-.3 2.4-1.4.5-2 1.1-4.5 1.7-6.3.6-1.8 1.3-3.4 1.3-5.5C21 5 19.5 3 17 3c-1.8 0-3.2.8-5 .8S8.8 3 7 3z" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Smile Care</h1>
              <p className="text-xs text-teal-100">
                Hospital Prescription &amp; Patient Management
              </p>
            </div>
          </div>

          {/* Auth Form Body */}
          <div className="p-6">
            <div className="mb-5">
              <h2 className="text-base font-bold text-slate-900">
                {bootstrapNeeded ? "Initial Hospital Setup" : "Workstation Sign In"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {bootstrapNeeded
                  ? "Create the primary hospital Administrator account to initialize Smile Care."
                  : "Enter your hospital credentials to open your clinical workspace."}
              </p>
            </div>

            {(!isOnline || !dbHealthy) && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Cloud database unreachable. Check your internet connection before signing in.</span>
              </div>
            )}

            {bootstrapSuccess && (
              <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                {bootstrapSuccess}
              </div>
            )}

            {(errorMsg || authError) && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {errorMsg || authError}
              </div>
            )}

            {checkingBootstrap ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Connecting to Smile Care Cloud...
              </div>
            ) : bootstrapNeeded ? (
              <form onSubmit={handleBootstrapAdmin} className="space-y-3.5">
                <div>
                  <Label required>Administrator Full Name</Label>
                  <Input
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Dr. Sunil U. Naranwar"
                  />
                </div>
                <div>
                  <Label required>Administrator Email</Label>
                  <Input
                    required
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@smilecare.in"
                  />
                </div>
                <div>
                  <Label>Mobile Number</Label>
                  <Input
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="7770076505"
                  />
                </div>
                <div>
                  <Label required>Password (min 8 characters)</Label>
                  <Input
                    required
                    minLength={8}
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Create a strong password"
                  />
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  <UserPlus className="h-4 w-4" />
                  <span>{submitting ? "Creating Administrator..." : "Initialize Administrator"}</span>
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <Label required>Email Address</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      required
                      type="email"
                      autoFocus
                      className="pl-9"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="doctor@smilecare.in"
                    />
                  </div>
                </div>
                <div>
                  <Label required>Password</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      required
                      type="password"
                      className="pl-9"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" size="lg" disabled={submitting || !dbHealthy}>
                  {submitting ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-clinicTeal-600" /> Role-Protected Access
              </span>
              <span>Windows Desktop v1.0.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
