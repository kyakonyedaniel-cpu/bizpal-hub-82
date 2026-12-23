const DB_NAME = 'smartbiz-offline';
const DB_VERSION = 2;

export type OutboxTable = 'products' | 'customers';

export interface OutboxEntry {
  opId?: number;
  table: OutboxTable;
  action: 'upsert';
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError: string | null;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('offline_sales')) {
        db.createObjectStore('offline_sales', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('offline_expenses')) {
        db.createObjectStore('offline_expenses', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'opId', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAll<T>(storeName: string): Promise<T[]> {
  return openDB().then(db => new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  }));
}

function putRecord(storeName: string, value: Record<string, unknown>): Promise<void> {
  return openDB().then(db => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).add(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

function deleteRecord(storeName: string, key: IDBValidKey): Promise<void> {
  return openDB().then(db => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

function updateRecord(storeName: string, value: Record<string, unknown>): Promise<void> {
  return openDB().then(db => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

const withClientId = (record: Record<string, unknown>): Record<string, unknown> => ({
  ...record,
  id: typeof record.id === 'string' && record.id ? record.id : crypto.randomUUID(),
});

// ---------------------------------------------------------------------------
// Legacy queues (sales / expenses created offline before the unified outbox)
// ---------------------------------------------------------------------------

export async function saveOfflineSale(sale: Record<string, unknown>) {
  await putRecord('offline_sales', { ...withClientId(sale), _offline: true, _timestamp: Date.now() });
}

export async function saveOfflineExpense(expense: Record<string, unknown>) {
  await putRecord('offline_expenses', { ...withClientId(expense), _offline: true, _timestamp: Date.now() });
}

export type LegacyOfflineRecord = Record<string, unknown> & { _timestamp?: number };

export function getOfflineSales(): Promise<LegacyOfflineRecord[]> {
  return getAll<LegacyOfflineRecord>('offline_sales');
}

export function getOfflineExpenses(): Promise<LegacyOfflineRecord[]> {
  return getAll<LegacyOfflineRecord>('offline_expenses');
}

async function clearStore(storeName: string): Promise<void> {
  const records = await getAll<LegacyOfflineRecord>(storeName);
  for (const record of records) {
    if (record.id !== undefined) await deleteRecord(storeName, record.id as IDBValidKey);
  }
}

export async function clearOfflineSales() {
  await clearStore('offline_sales');
}

export async function clearOfflineExpenses() {
  await clearStore('offline_expenses');
}

export async function deleteOfflineSale(key: IDBValidKey) {
  await deleteRecord('offline_sales', key);
}

export async function deleteOfflineExpense(key: IDBValidKey) {
  await deleteRecord('offline_expenses', key);
}

// ---------------------------------------------------------------------------
// Unified outbox for products and customers
// ---------------------------------------------------------------------------

export async function queueUpsert(table: OutboxTable, payload: Record<string, unknown>): Promise<void> {
  const entry: OutboxEntry = {
    table,
    action: 'upsert',
    payload: withClientId(payload),
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
  };
  await putRecord('outbox', entry as unknown as Record<string, unknown>);
}

export function getOutboxEntries(): Promise<OutboxEntry[]> {
  return getAll<OutboxEntry>('outbox');
}

/** Payloads queued for a table, oldest first - used to merge into lists. */
export async function getPendingUpserts(table: OutboxTable): Promise<Record<string, unknown>[]> {
  const entries = await getOutboxEntries();
  return entries
    .filter(e => e.table === table)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(e => e.payload);
}

export async function deleteOutboxEntry(opId: number) {
  await deleteRecord('outbox', opId);
}

export async function recordOutboxFailure(entry: OutboxEntry, message: string) {
  if (entry.opId === undefined) return;
  await updateRecord('outbox', {
    ...(entry as unknown as Record<string, unknown>),
    attempts: (entry.attempts ?? 0) + 1,
    lastError: message,
  });
}

export async function discardFailedOutbox(): Promise<number> {
  const entries = await getOutboxEntries();
  const failed = entries.filter(e => (e.attempts ?? 0) > 0);
  for (const entry of failed) {
    if (entry.opId !== undefined) await deleteOutboxEntry(entry.opId);
  }
  return failed.length;
}

export async function getPendingSummary(): Promise<{ total: number; failed: number }> {
  const [sales, expenses, outbox] = await Promise.all([
    getOfflineSales(),
    getOfflineExpenses(),
    getOutboxEntries(),
  ]);
  return {
    total: sales.length + expenses.length + outbox.length,
    failed: outbox.filter(e => (e.attempts ?? 0) > 0).length,
  };
}

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested)
// ---------------------------------------------------------------------------

export interface TimestampedOp {
  ts: number;
}

/** Stable sort by timestamp so offline work replays in the order it was made. */
export function sortByTimestamp<T extends TimestampedOp>(ops: T[]): T[] {
  return ops
    .map((op, index) => ({ op, index }))
    .sort((a, b) => (a.op.ts - b.op.ts) || (a.index - b.index))
    .map(({ op }) => op);
}

/** Merge locally-created records over server rows (same id replaces). */
export function mergePendingById<T extends { id: string }>(rows: T[], pending: Record<string, unknown>[]): T[] {
  const byId = new Map<string, T>();
  for (const row of rows) byId.set(row.id, row);
  for (const item of pending) {
    if (typeof item.id === 'string' && item.id) byId.set(item.id, item as T);
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------------------
// Local snapshots so lists still work with no connection
// ---------------------------------------------------------------------------

const cacheStorageKey = (key: string) => `smartbiz-cache-${key}`;

export function cacheRows(key: string, rows: unknown[]): void {
  try {
    localStorage.setItem(cacheStorageKey(key), JSON.stringify(rows));
  } catch {
    // Storage full/blocked: caching is best-effort.
  }
}

export function getCachedRows<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(cacheStorageKey(key));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const productCacheKey = (userId: string, scope: string) => `products:${userId}:${scope}`;
export const inventoryCacheKey = (userId: string, scope: string) => `inventory-products:${userId}:${scope}`;
export const customerCacheKey = (userId: string) => `customers:${userId}`;
export const expenseCacheKey = (userId: string, scope: string) => `expenses:${userId}:${scope}`;
