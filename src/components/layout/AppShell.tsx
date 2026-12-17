import * as React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Pill,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  UserPlus,
  Users,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useHospitalSettings } from "@/hooks/useHospitalSettings";
import { DesktopTitleBar } from "@/components/layout/DesktopTitleBar";
import { Badge } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/database";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, roles: ["admin", "doctor", "staff"] },
  { label: "Patients", to: "/patients", icon: Users, roles: ["admin", "doctor", "staff"] },
  { label: "Add Patient", to: "/patients/new", icon: UserPlus, roles: ["admin", "doctor", "staff"] },
  { label: "Consultations", to: "/consultations", icon: ClipboardList, roles: ["admin", "doctor"] },
  { label: "Prescriptions", to: "/prescriptions", icon: FileText, roles: ["admin", "doctor"] },
  { label: "Appointments", to: "/appointments", icon: CalendarClock, roles: ["admin", "doctor", "staff"] },
  { label: "Medicine Catalogue", to: "/medicines", icon: Pill, roles: ["admin", "doctor", "staff"] },
  { label: "Doctors", to: "/doctors", icon: Stethoscope, roles: ["admin", "doctor", "staff"] },
  { label: "Staff Management", to: "/staff", icon: UserCog, roles: ["admin"] },
  { label: "Reports", to: "/reports", icon: BarChart3, roles: ["admin", "doctor"] },
  { label: "Settings", to: "/settings", icon: Settings, roles: ["admin", "doctor", "staff"] },
];

export function AppShell() {
  const { profile, role, isOnline, dbHealthy, signOut, checkConnectionNow } = useAuth();
  const { data: hospital } = useHospitalSettings();
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = React.useState("");
  const [retrying, setRetrying] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  const visibleNav = NAV_ITEMS.filter((item) => role && item.roles.includes(role));

  // Desktop keyboard shortcuts (Ctrl+K search, Ctrl+N new patient, Ctrl+R new Rx)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (key === "n") {
        e.preventDefault();
        navigate("/patients/new");
      } else if (key === "r" && (role === "doctor" || role === "admin")) {
        e.preventDefault();
        navigate("/prescriptions/new");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, role]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/patients?q=${encodeURIComponent(q)}`);
  };

  const handleRetryConnection = async () => {
    setRetrying(true);
    await checkConnectionNow();
    setRetrying(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 text-slate-900">
      {/* Native Desktop Window Titlebar */}
      <DesktopTitleBar subtitle={hospital?.hospital_name ?? "Hospital Workstation"} />

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="flex w-60 shrink-0 select-none flex-col border-r border-slate-200 bg-white">
          {/* Clinic Badge */}
          <div className="border-b border-slate-100 px-4 py-3.5">
            <p className="truncate text-xs font-bold text-slate-900">
              {hospital?.hospital_name ?? "Smile Care Dental Clinic"}
            </p>
            <p className="truncate text-[11px] font-medium text-clinicTeal-600">
              {hospital?.hospital_name_mr ?? "स्माईल केअर डेंटल क्लिनिक"}
            </p>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2.5">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/" || item.to === "/patients"}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                    isActive
                      ? "bg-medical-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* User Footer + Logout */}
          <div className="border-t border-slate-100 p-2.5">
            <div className="mb-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-slate-900">{profile?.full_name}</p>
                <Badge variant={role === "admin" ? "blue" : role === "doctor" ? "teal" : "slate"} className="capitalize">
                  {role}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">{profile?.email}</p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Right Panel */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
          {/* Desktop Action Toolbar */}
          <header className="flex h-12 shrink-0 select-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-5">
            <form onSubmit={handleQuickSearch} className="relative w-96 max-w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search patient by Name, SC-ID, or Mobile (Ctrl+K)..."
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-medical-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-medical-500/20"
              />
            </form>

            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <div className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 lg:flex">
                <ShieldCheck className="h-3.5 w-3.5 text-medical-600" />
                <span>RLS Encrypted Session</span>
              </div>
            </div>
          </header>

          {/* Offline / Unreachable Cloud Warning Banner */}
          {(!isOnline || !dbHealthy) && (
            <div className="flex items-center justify-between gap-4 border-b border-amber-300 bg-amber-50 px-5 py-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-medium">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Internet or Supabase Cloud connection is unavailable. Unsaved clinical forms remain in memory; cloud saves are paused to prevent duplicates.
                </span>
              </div>
              <button
                type="button"
                onClick={handleRetryConnection}
                disabled={retrying}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", retrying && "animate-spin")} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Routed Desktop Workspace */}
          <main className="flex-1 overflow-y-auto p-5">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Bottom Desktop Status Bar */}
      <footer className="flex h-6 shrink-0 select-none items-center justify-between border-t border-slate-200 bg-slate-100 px-4 text-[11px] text-slate-500">
        <div className="flex items-center gap-4">
          <span>Workstation: Windows Desktop</span>
          <span>Shortcuts: Ctrl+K Search • Ctrl+N Add Patient{(role === "doctor" || role === "admin") ? " • Ctrl+R New Rx" : ""}</span>
        </div>
        <div className="flex items-center gap-3">
          <span>Paper: {hospital?.paper_size ?? "A4"}</span>
          <span>Smile Care v1.0.0</span>
        </div>
      </footer>
    </div>
  );
}
