import { supabase } from '@/integrations/supabase/client';
import {
  deleteOfflineExpense,
  deleteOfflineSale,
  deleteOutboxEntry,
  getOfflineExpenses,
  getOfflineSales,
  getOutboxEntries,
  getPendingSummary,
  recordOutboxFailure,
  sortByTimestamp,
  type OutboxEntry,
} from '@/lib/offlineDb';

export interface SyncResult {
  synced: number;
  failed: number;
  remaining: number;
}

type SyncOp =
  | { kind: 'sale' | 'expense'; ts: number; store: 'offline_sales' | 'offline_expenses'; key: IDBValidKey; payload: Record<string, unknown> }
  | { kind: 'upsert'; ts: number; entry: OutboxEntry };

interface PostgrestLike {
  upsert: (values: Record<string, unknown>, options?: { onConflict?: string; ignoreDuplicates?: boolean }) => PromiseLike<{ error: { message: string } | null }>;
  insert: (values: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
}

const clientFor = (table: string): PostgrestLike =>
  supabase.from(table as never) as unknown as PostgrestLike;

function cleanLegacy(record: Record<string, unknown>): Record<string, unknown> {
  const { _offline, _timestamp, ...rest } = record;
  // Legacy rows queued before client UUIDs have a numeric IndexedDB key;
  // only keep a real UUID id so retries stay idempotent.
  if (typeof rest.id !== 'string') delete rest.id;
  return rest;
}

async function collectOps(): Promise<SyncOp[]> {
  const [sales, expenses, outbox] = await Promise.all([
    getOfflineSales(),
    getOfflineExpenses(),
    getOutboxEntries(),
  ]);

  const ops: SyncOp[] = [];
  for (const sale of sales) {
    ops.push({ kind: 'sale', ts: sale._timestamp ?? 0, store: 'offline_sales', key: sale.id as IDBValidKey, payload: cleanLegacy(sale) });
  }
  for (const expense of expenses) {
    ops.push({ kind: 'expense', ts: expense._timestamp ?? 0, store: 'offline_expenses', key: expense.id as IDBValidKey, payload: cleanLegacy(expense) });
  }
  for (const entry of outbox) {
    ops.push({ kind: 'upsert', ts: entry.createdAt ?? 0, entry });
  }
  return sortByTimestamp(ops);
}

let syncing = false;

/**
 * Replay every queued offline change in the order it was made.
 * Records keep their client-generated UUIDs and are upserted idempotently,
 * so a retry after a dropped connection can never duplicate a sale,
 * expense, product or customer.
 */
export async function syncPending(): Promise<SyncResult> {
  const empty: SyncResult = { synced: 0, failed: 0, remaining: 0 };
  if (syncing || !navigator.onLine) return empty;
  syncing = true;

  let synced = 0;
  let failed = 0;
  try {
    const ops = await collectOps();
    for (const op of ops) {
      if (!navigator.onLine) break;
      let errorMessage: string | null = null;
      try {
        if (op.kind === 'upsert') {
          const { error } = await clientFor(op.entry.table).upsert(op.entry.payload, { onConflict: 'id' });
          if (error) errorMessage = error.message;
          else if (op.entry.opId !== undefined) await deleteOutboxEntry(op.entry.opId);
        } else {
          const table = op.kind === 'sale' ? 'sales' : 'expenses';
          const client = clientFor(table);
          const hasUuidId = typeof op.payload.id === 'string';
          const { error } = hasUuidId
            ? await client.upsert(op.payload, { onConflict: 'id', ignoreDuplicates: true })
            : await client.insert(op.payload);
          if (error) errorMessage = error.message;
          else if (op.store === 'offline_sales') await deleteOfflineSale(op.key);
          else await deleteOfflineExpense(op.key);
        }
      } catch (err) {
        errorMessage = err instanceof Error ? err.message : 'Network error';
      }

      if (errorMessage) {
        failed++;
        if (op.kind === 'upsert') await recordOutboxFailure(op.entry, errorMessage);
        console.error('Offline sync failed:', errorMessage);
        // A network failure means the rest will fail too; stop and keep order.
        if (/fetch|network/i.test(errorMessage)) break;
      } else {
        synced++;
      }
    }
  } finally {
    syncing = false;
  }

  const summary = await getPendingSummary().catch(() => ({ total: 0, failed: 0 }));
  return { synced, failed, remaining: summary.total };
}
