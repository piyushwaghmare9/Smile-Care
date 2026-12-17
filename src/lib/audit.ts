import { supabase } from "@/lib/supabase";
import type { UserRole } from "@/types/database";

export async function recordAuditLog(params: {
  actorId: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await supabase.from("audit_logs").insert({
      actor_id: params.actorId,
      actor_role: params.actorRole,
      actor_name: params.actorName,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      summary: params.summary,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.warn("Failed to write audit log:", err);
  }
}
