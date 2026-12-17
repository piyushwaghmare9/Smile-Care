import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getSecretKey(): string {
  const secretKeysJson = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysJson) {
    try {
      const parsed = JSON.parse(secretKeysJson);
      if (parsed?.default) return parsed.default;
    } catch {
      // Fallback
    }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!legacy) {
    throw new Error("Server configuration missing secret key");
  }
  return legacy;
}

function getPublishableKey(): string {
  const pubKeysJson = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (pubKeysJson) {
    try {
      const parsed = JSON.parse(pubKeysJson);
      if (parsed?.default) return parsed.default;
    } catch {
      // Fallback
    }
  }
  const legacy = Deno.env.get("SUPABASE_ANON_KEY");
  if (!legacy) {
    throw new Error("Server configuration missing publishable key");
  }
  return legacy;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const adminClient = createClient(supabaseUrl, getSecretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const payload = await req.json();
    const action = payload?.action as string;

    // Public status check: returns true only when zero profiles exist
    if (action === "check_bootstrap_needed") {
      const { count, error } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true });
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({ needed: (count ?? 0) === 0 });
    }

    // One-time first-admin bootstrap (strictly blocked once any profile exists)
    if (action === "bootstrap_first_admin") {
      const { count, error: countErr } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true });
      if (countErr) return jsonResponse({ error: countErr.message }, 500);
      if ((count ?? 0) > 0) {
        return jsonResponse({ error: "Initial setup is already completed. Contact an administrator." }, 403);
      }

      const email = String(payload.email ?? "").trim().toLowerCase();
      const password = String(payload.password ?? "");
      const fullName = String(payload.full_name ?? "").trim();
      const phone = payload.phone ? String(payload.phone).trim() : null;

      if (!email || password.length < 8 || !fullName) {
        return jsonResponse({ error: "Full name, valid email, and password (min 8 chars) are required" }, 400);
      }

      const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

      if (createErr || !createdAuth?.user) {
        return jsonResponse({ error: createErr?.message ?? "Failed to create admin user" }, 400);
      }

      const newUserId = createdAuth.user.id;
      const { error: profileErr } = await adminClient.from("profiles").insert({
        id: newUserId,
        email,
        full_name: fullName,
        role: "admin",
        phone,
        is_active: true,
      });

      if (profileErr) {
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: profileErr.message }, 400);
      }

      await adminClient.from("audit_logs").insert({
        actor_id: newUserId,
        actor_role: "admin",
        actor_name: fullName,
        action: "ADMIN_BOOTSTRAP",
        entity_type: "profile",
        entity_id: newUserId,
        summary: `Initialized first administrator account (${email})`,
      });

      return jsonResponse({ success: true, user_id: newUserId });
    }

    // All remaining actions require an authenticated active admin JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing authorization token" }, 401);
    }
    const token = authHeader.slice("Bearer ".length).trim();

    const userClient = createClient(supabaseUrl, getPublishableKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser(token);
    if (userErr || !userData?.user) {
      return jsonResponse({ error: "Invalid or expired session" }, 401);
    }

    const { data: callerProfile, error: callerErr } = await adminClient
      .from("profiles")
      .select("id, full_name, role, is_active")
      .eq("id", userData.user.id)
      .single();

    if (callerErr || !callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
      return jsonResponse({ error: "Administrator privileges required" }, 403);
    }

    if (action === "create_user") {
      const email = String(payload.email ?? "").trim().toLowerCase();
      const password = String(payload.password ?? "");
      const fullName = String(payload.full_name ?? "").trim();
      const role = String(payload.role ?? "").trim();
      const phone = payload.phone ? String(payload.phone).trim() : null;

      if (!email || !password || password.length < 8 || !fullName || !["admin", "doctor", "staff"].includes(role)) {
        return jsonResponse({ error: "Invalid user creation fields (password must be at least 8 characters)" }, 400);
      }

      if (role === "doctor") {
        const qualification = String(payload.qualification ?? "").trim();
        const registrationNumber = String(payload.registration_number ?? "").trim();
        if (!qualification || !registrationNumber) {
          return jsonResponse({ error: "Qualification and Medical Registration Number are required for doctors" }, 400);
        }
      }

      const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

      if (createAuthErr || !createdAuth?.user) {
        return jsonResponse({ error: createAuthErr?.message ?? "Failed to create auth account" }, 400);
      }

      const newUserId = createdAuth.user.id;

      const { error: profileErr } = await adminClient.from("profiles").insert({
        id: newUserId,
        email,
        full_name: fullName,
        role,
        phone,
        is_active: true,
        must_change_password: Boolean(payload.must_change_password ?? false),
      });

      if (profileErr) {
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: profileErr.message }, 400);
      }

      if (role === "doctor") {
        const { error: docErr } = await adminClient.from("doctors").insert({
          profile_id: newUserId,
          department_id: payload.department_id || null,
          full_name: fullName,
          display_name_mr: payload.display_name_mr ? String(payload.display_name_mr).trim() : null,
          qualification: String(payload.qualification).trim(),
          qualification_mr: payload.qualification_mr ? String(payload.qualification_mr).trim() : null,
          registration_number: String(payload.registration_number).trim(),
          specialization: payload.specialization ? String(payload.specialization).trim() : null,
          phone,
          email,
          is_active: true,
        });
        if (docErr) {
          await adminClient.from("profiles").delete().eq("id", newUserId);
          await adminClient.auth.admin.deleteUser(newUserId);
          return jsonResponse({ error: docErr.message }, 400);
        }
      } else if (role === "staff") {
        const { error: staffErr } = await adminClient.from("staff").insert({
          profile_id: newUserId,
          department_id: payload.department_id || null,
          full_name: fullName,
          designation: payload.designation ? String(payload.designation).trim() : "Front Desk & Registration",
          employee_code: payload.employee_code ? String(payload.employee_code).trim() : null,
          phone,
          is_active: true,
        });
        if (staffErr) {
          await adminClient.from("profiles").delete().eq("id", newUserId);
          await adminClient.auth.admin.deleteUser(newUserId);
          return jsonResponse({ error: staffErr.message }, 400);
        }
      }

      await adminClient.from("audit_logs").insert({
        actor_id: callerProfile.id,
        actor_role: callerProfile.role,
        actor_name: callerProfile.full_name,
        action: "USER_CREATE",
        entity_type: "profile",
        entity_id: newUserId,
        summary: `Created ${role} account for ${fullName} (${email})`,
        metadata: { role, email },
      });

      return jsonResponse({ success: true, user_id: newUserId });
    }

    if (action === "set_user_status") {
      const targetId = String(payload.user_id ?? "");
      const isActive = Boolean(payload.is_active);
      if (!targetId) return jsonResponse({ error: "user_id is required" }, 400);
      if (targetId === callerProfile.id && !isActive) {
        return jsonResponse({ error: "You cannot deactivate your own administrator account" }, 400);
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", targetId)
        .select("id, full_name, role, email")
        .single();

      if (targetErr || !targetProfile) {
        return jsonResponse({ error: targetErr?.message ?? "User not found" }, 400);
      }

      if (targetProfile.role === "doctor") {
        await adminClient.from("doctors").update({ is_active: isActive }).eq("profile_id", targetId);
      } else if (targetProfile.role === "staff") {
        await adminClient.from("staff").update({ is_active: isActive }).eq("profile_id", targetId);
      }

      await adminClient.from("audit_logs").insert({
        actor_id: callerProfile.id,
        actor_role: callerProfile.role,
        actor_name: callerProfile.full_name,
        action: isActive ? "USER_ACTIVATE" : "USER_DEACTIVATE",
        entity_type: "profile",
        entity_id: targetId,
        summary: `${isActive ? "Activated" : "Deactivated"} ${targetProfile.full_name} (${targetProfile.role})`,
      });

      return jsonResponse({ success: true });
    }

    if (action === "update_user_role") {
      const targetId = String(payload.user_id ?? "");
      const newRole = String(payload.role ?? "");
      if (!targetId || !["admin", "doctor", "staff"].includes(newRole)) {
        return jsonResponse({ error: "Valid user_id and role required" }, 400);
      }
      if (targetId === callerProfile.id && newRole !== "admin") {
        return jsonResponse({ error: "You cannot downgrade your own administrator role" }, 400);
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from("profiles")
        .update({ role: newRole })
        .eq("id", targetId)
        .select("id, full_name, email, phone")
        .single();

      if (targetErr || !targetProfile) {
        return jsonResponse({ error: targetErr?.message ?? "User not found" }, 400);
      }

      if (newRole === "staff") {
        await adminClient.from("staff").upsert(
          {
            profile_id: targetId,
            full_name: targetProfile.full_name,
            phone: targetProfile.phone,
            designation: payload.designation || "Hospital Staff",
            is_active: true,
          },
          { onConflict: "profile_id" },
        );
      } else if (newRole === "doctor" && payload.qualification && payload.registration_number) {
        await adminClient.from("doctors").upsert(
          {
            profile_id: targetId,
            full_name: targetProfile.full_name,
            qualification: payload.qualification,
            registration_number: payload.registration_number,
            phone: targetProfile.phone,
            email: targetProfile.email,
            is_active: true,
          },
          { onConflict: "profile_id" },
        );
      }

      await adminClient.from("audit_logs").insert({
        actor_id: callerProfile.id,
        actor_role: callerProfile.role,
        actor_name: callerProfile.full_name,
        action: "USER_ROLE_CHANGE",
        entity_type: "profile",
        entity_id: targetId,
        summary: `Changed role of ${targetProfile.full_name} to ${newRole}`,
      });

      return jsonResponse({ success: true });
    }

    if (action === "reset_password") {
      const targetId = String(payload.user_id ?? "");
      const newPassword = String(payload.new_password ?? "");
      if (!targetId || newPassword.length < 8) {
        return jsonResponse({ error: "Valid user_id and password (min 8 chars) required" }, 400);
      }

      const { error: resetErr } = await adminClient.auth.admin.updateUserById(targetId, {
        password: newPassword,
      });
      if (resetErr) return jsonResponse({ error: resetErr.message }, 400);

      await adminClient.from("profiles").update({ must_change_password: true }).eq("id", targetId);

      await adminClient.from("audit_logs").insert({
        actor_id: callerProfile.id,
        actor_role: callerProfile.role,
        actor_name: callerProfile.full_name,
        action: "USER_PASSWORD_RESET",
        entity_type: "profile",
        entity_id: targetId,
        summary: `Reset password for user ${targetId}`,
      });

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Unsupported action" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return jsonResponse({ error: message }, 500);
  }
});
