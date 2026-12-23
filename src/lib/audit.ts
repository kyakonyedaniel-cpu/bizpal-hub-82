import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

export type AuditAction = 'create' | 'update' | 'delete' | 'reset' | 'security' | 'payment' | 'backup';

/**
 * Append an entry to the audit trail. Fire-and-forget: auditing must never
 * break the action it records (e.g. before the migration is applied).
 */
export const logAudit = async (
  action: AuditAction,
  entity: string,
  entityId?: string | null,
  details?: Record<string, unknown>,
) => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    await supabase.from('audit_logs').insert({
      user_id: session.user.id,
      action,
      entity,
      entity_id: entityId ?? null,
      details: (details ?? null) as Json | null,
    });
  } catch {
    // Ignore: the audit trail is best-effort.
  }
};
