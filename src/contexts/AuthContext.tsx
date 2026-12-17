import * as React from "react";
import type { Session, User } from "@supabase/supabase-js";
import { checkSupabaseConnectivity, isSupabaseConfigured, supabase } from "@/lib/supabase";
import { recordAuditLog } from "@/lib/audit";
import type { Doctor, Profile, StaffMember, UserRole } from "@/types/database";

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  doctor: Doctor | null;
  staff: StaffMember | null;
  role: UserRole | null;
  loading: boolean;
  isOnline: boolean;
  dbHealthy: boolean;
  latencyMs: number | null;
  authError: string | null;
}

interface AuthContextValue extends AuthState {
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: (reason?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  checkConnectionNow: () => Promise<boolean>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>({
    session: null,
    user: null,
    profile: null,
    doctor: null,
    staff: null,
    role: null,
    loading: true,
    isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
    dbHealthy: true,
    latencyMs: null,
    authError: null,
  });

  const inactivityLimitMsRef = React.useRef<number>(60 * 60 * 1000);
  const lastActivityRef = React.useRef<number>(Date.now());

  const loadUserContext = React.useCallback(async (session: Session | null) => {
    if (!session?.user) {
      setState((prev) => ({
        ...prev,
        session: null,
        user: null,
        profile: null,
        doctor: null,
        staff: null,
        role: null,
        loading: false,
      }));
      return;
    }

    try {
      const { data: profile, error: profileErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (profileErr || !profile) {
        await supabase.auth.signOut();
        setState((prev) => ({
          ...prev,
          session: null,
          user: null,
          profile: null,
          doctor: null,
          staff: null,
          role: null,
          loading: false,
          authError: "Account profile not found. Please contact your hospital administrator.",
        }));
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setState((prev) => ({
          ...prev,
          session: null,
          user: null,
          profile: null,
          doctor: null,
          staff: null,
          role: null,
          loading: false,
          authError: "Your account is currently deactivated. Contact the hospital administrator.",
        }));
        return;
      }

      let doctor: Doctor | null = null;
      let staff: StaffMember | null = null;

      if (profile.role === "doctor") {
        const { data: docData } = await supabase
          .from("doctors")
          .select("*, departments(name)")
          .eq("profile_id", profile.id)
          .maybeSingle();
        doctor = (docData as Doctor | null) ?? null;
      } else if (profile.role === "staff") {
        const { data: staffData } = await supabase
          .from("staff")
          .select("*")
          .eq("profile_id", profile.id)
          .maybeSingle();
        staff = (staffData as StaffMember | null) ?? null;
      }

      // Fetch configured session timeout
      const { data: settings } = await supabase
        .from("hospital_settings")
        .select("session_timeout_minutes")
        .eq("id", 1)
        .maybeSingle();

      if (settings?.session_timeout_minutes) {
        inactivityLimitMsRef.current = settings.session_timeout_minutes * 60 * 1000;
      }

      setState((prev) => ({
        ...prev,
        session,
        user: session.user,
        profile: profile as Profile,
        doctor,
        staff,
        role: profile.role as UserRole,
        loading: false,
        authError: null,
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        authError: err instanceof Error ? err.message : "Failed to load user session",
      }));
    }
  }, []);

  const checkConnectionNow = React.useCallback(async () => {
    const browserOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
    if (!browserOnline) {
      setState((prev) => ({ ...prev, isOnline: false, dbHealthy: false, latencyMs: null }));
      return false;
    }
    const health = await checkSupabaseConnectivity();
    setState((prev) => ({
      ...prev,
      isOnline: browserOnline,
      dbHealthy: health.ok,
      latencyMs: health.ok ? health.latencyMs : null,
    }));
    return health.ok;
  }, []);

  React.useEffect(() => {
    if (!isSupabaseConfigured) {
      setState((prev) => ({
        ...prev,
        loading: false,
        dbHealthy: false,
        authError: "Supabase configuration missing in environment variables.",
      }));
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      loadUserContext(data.session);
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      loadUserContext(session);
    });

    checkConnectionNow();
    const healthTimer = setInterval(checkConnectionNow, 30000);
    const onOnline = () => checkConnectionNow();
    const onOffline = () =>
      setState((prev) => ({ ...prev, isOnline: false, dbHealthy: false, latencyMs: null }));

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      authSub.subscription.unsubscribe();
      clearInterval(healthTimer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadUserContext, checkConnectionNow]);

  const signOut = React.useCallback(
    async (reason?: string) => {
      if (state.profile) {
        await recordAuditLog({
          actorId: state.profile.id,
          actorRole: state.profile.role,
          actorName: state.profile.full_name,
          action: "USER_LOGOUT",
          entityType: "profile",
          entityId: state.profile.id,
          summary: reason ? `Signed out (${reason})` : "Signed out",
        });
      }
      await supabase.auth.signOut();
      setState((prev) => ({
        ...prev,
        session: null,
        user: null,
        profile: null,
        doctor: null,
        staff: null,
        role: null,
        authError: reason ?? null,
      }));
    },
    [state.profile],
  );

  // Automatic inactivity expiration
  React.useEffect(() => {
    if (!state.session) return;
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));

    const timer = setInterval(() => {
      if (Date.now() - lastActivityRef.current > inactivityLimitMsRef.current) {
        signOut("Session expired due to inactivity. Please sign in again.");
      }
    }, 30000);

    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, [state.session, signOut]);

  const signIn = async (email: string, password: string): Promise<{ error?: string }> => {
    setState((prev) => ({ ...prev, authError: null }));
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error || !data.user || !data.session) {
      return { error: error?.message ?? "Invalid email or password" };
    }

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (profErr || !profile) {
      await supabase.auth.signOut();
      return { error: "Account profile not found. Contact your administrator." };
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      return { error: "This account has been deactivated by the administrator." };
    }

    await supabase
      .from("profiles")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", data.user.id);

    await recordAuditLog({
      actorId: profile.id,
      actorRole: profile.role,
      actorName: profile.full_name,
      action: "USER_LOGIN",
      entityType: "profile",
      entityId: profile.id,
      summary: `${profile.full_name} (${profile.role}) signed in`,
    });

    lastActivityRef.current = Date.now();
    await loadUserContext(data.session);
    return {};
  };

  const refreshProfile = async () => {
    const { data } = await supabase.auth.getSession();
    await loadUserContext(data.session);
  };

  return (
    <AuthContext.Provider
      value={{
        ...state,
        signIn,
        signOut,
        refreshProfile,
        checkConnectionNow,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
