import { supabase } from '@/integrations/supabase/client';
import { PAGE_SIZE } from '@/lib/fetchAllPages';
import { normalizeBusinessTypes } from '@/lib/businessTypes';

export const BACKUP_TABLES = ['branches', 'customers', 'products', 'staff', 'expenses', 'sales', 'restaurant_tables', 'appointments'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export type BackupRow = Record<string, unknown>;

export interface BackupProfileSettings {
  business_name: string | null;
  whatsapp_number: string | null;
  whatsapp_reports_enabled: boolean;
  /** Null when the backup predates business types (leave untouched on restore). */
  business_types: string[] | null;
}

export interface SmartBizBackup {
  app: 'SmartBiz Manager';
  format: 'smartbiz-backup';
  version: 1;
  exportedAt: string;
  sourceUserId: string | null;
  profile: BackupProfileSettings | null;
  data: Record<BackupTable, BackupRow[]>;
}

export interface ExistingSnapshot {
  branches: { id: string }[];
  customers: { id: string }[];
  products: { id: string; barcode: string | null }[];
  staff: { id: string }[];
  expenses: { id: string }[];
  sales: { id: string }[];
  restaurant_tables: { id: string }[];
  appointments: { id: string }[];
}

type InsertRow = Record<string, unknown>;

export interface RestorePlan {
  inserts: Record<BackupTable, InsertRow[]>;
  skipped: Record<BackupTable, number>;
  counts: Record<BackupTable, number>;
  stockFixes: { id: string; stock_quantity: number }[];
  profileSettings: BackupProfileSettings | null;
  blockedReason: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (row: BackupRow, key: string): string => {
  const value = row[key];
  return typeof value === 'string' ? value : '';
};

const nullableStr = (row: BackupRow, key: string): string | null => {
  const value = row[key];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
};

const num = (row: BackupRow, key: string, fallback: number): number => {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
};

const nullableNum = (row: BackupRow, key: string): number | null => {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

const optionalDate = (row: BackupRow, key: string): string | undefined => {
  const value = row[key];
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
};

const normalizeBarcode = (barcode: string) => barcode.trim().toUpperCase();

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Fetch every row of a table for the user, page by page. Unlike the
 * dashboard helper this throws on error: a partial backup is worse
 * than no backup.
 */
async function fetchTableStrict(userId: string, table: BackupTable): Promise<BackupRow[]> {
  const rows: BackupRow[] = [];
  let from = 0;
  for (;;) {
    const query = supabase.from(table).select('*').eq('user_id', userId).order('id').range(from, from + PAGE_SIZE - 1);
    const { data, error } = (await query) as unknown as PageResult<BackupRow>;
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
    from += page.length;
  }
}

export async function createBackup(userId: string): Promise<SmartBizBackup> {
  const [branches, customers, products, staff, expenses, sales, restaurantTables, appointments, profileRes] = await Promise.all([
    fetchTableStrict(userId, 'branches'),
    fetchTableStrict(userId, 'customers'),
    fetchTableStrict(userId, 'products'),
    fetchTableStrict(userId, 'staff'),
    fetchTableStrict(userId, 'expenses'),
    fetchTableStrict(userId, 'sales'),
    fetchTableStrict(userId, 'restaurant_tables'),
    fetchTableStrict(userId, 'appointments'),
    supabase
      .from('profiles')
      .select('business_name, whatsapp_number, whatsapp_reports_enabled, business_types')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  const p = profileRes.data as (BackupProfileSettings & { business_types?: string[] | null }) | null;

  return {
    app: 'SmartBiz Manager',
    format: 'smartbiz-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceUserId: userId,
    profile: p
      ? {
          business_name: p.business_name ?? null,
          whatsapp_number: p.whatsapp_number ?? null,
          whatsapp_reports_enabled: p.whatsapp_reports_enabled === true,
          business_types: normalizeBusinessTypes(p.business_types),
        }
      : null,
    data: { branches, customers, products, staff, expenses, sales, restaurant_tables: restaurantTables, appointments },
  };
}

export function backupFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `smartbiz-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackup(text: string): SmartBizBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not a SmartBiz backup (invalid JSON).');
  }
  if (!isRecord(parsed) || parsed.format !== 'smartbiz-backup') {
    throw new Error('This file was not created by SmartBiz Manager backup.');
  }
  if (parsed.version !== 1) {
    throw new Error('This backup was made by a newer version of SmartBiz. Please update the app and try again.');
  }
  const rawData = isRecord(parsed.data) ? parsed.data : {};
  const data = { branches: [], customers: [], products: [], staff: [], expenses: [], sales: [], restaurant_tables: [], appointments: [] } as Record<BackupTable, BackupRow[]>;
  for (const table of BACKUP_TABLES) {
    const rows = rawData[table];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) throw new Error(`Backup section "${table}" is damaged.`);
    data[table] = rows.filter(isRecord);
  }

  let profile: BackupProfileSettings | null = null;
  if (isRecord(parsed.profile)) {
    profile = {
      business_name: nullableStr(parsed.profile, 'business_name'),
      whatsapp_number: nullableStr(parsed.profile, 'whatsapp_number'),
      whatsapp_reports_enabled: parsed.profile.whatsapp_reports_enabled === true,
      business_types: Array.isArray(parsed.profile.business_types)
        ? normalizeBusinessTypes(parsed.profile.business_types)
        : null,
    };
  }

  return {
    app: 'SmartBiz Manager',
    format: 'smartbiz-backup',
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    sourceUserId: typeof parsed.sourceUserId === 'string' ? parsed.sourceUserId : null,
    profile,
    data,
  };
}

export async function fetchExistingSnapshot(userId: string): Promise<ExistingSnapshot> {
  const [branches, customers, products, staff, expenses, sales, restaurantTables, appointments] = await Promise.all([
    fetchTableStrict(userId, 'branches'),
    fetchTableStrict(userId, 'customers'),
    fetchTableStrict(userId, 'products'),
    fetchTableStrict(userId, 'staff'),
    fetchTableStrict(userId, 'expenses'),
    fetchTableStrict(userId, 'sales'),
    fetchTableStrict(userId, 'restaurant_tables'),
    fetchTableStrict(userId, 'appointments'),
  ]);
  const onlyIds = (rows: BackupRow[]) => rows.map(r => ({ id: str(r, 'id') })).filter(r => r.id);
  return {
    branches: onlyIds(branches),
    customers: onlyIds(customers),
    products: products.map(r => ({ id: str(r, 'id'), barcode: nullableStr(r, 'barcode') })).filter(r => r.id),
    staff: onlyIds(staff),
    expenses: onlyIds(expenses),
    sales: onlyIds(sales),
    restaurant_tables: onlyIds(restaurantTables),
    appointments: onlyIds(appointments),
  };
}

/**
 * Work out what a restore would do, without touching the database:
 * records that already exist are skipped, a product whose barcode matches
 * an existing product is mapped onto it, and free-plan limits are checked
 * before anything is written.
 */
export function planRestore(
  backup: SmartBizBackup,
  existing: ExistingSnapshot,
  currentUserId: string,
  plan: string | null | undefined,
): RestorePlan {
  const counts = { branches: 0, customers: 0, products: 0, staff: 0, expenses: 0, sales: 0, restaurant_tables: 0, appointments: 0 } as Record<BackupTable, number>;
  const skipped = { branches: 0, customers: 0, products: 0, staff: 0, expenses: 0, sales: 0, restaurant_tables: 0, appointments: 0 } as Record<BackupTable, number>;
  const inserts = { branches: [], customers: [], products: [], staff: [], expenses: [], sales: [], restaurant_tables: [], appointments: [] } as Record<BackupTable, InsertRow[]>;
  const stockFixes: { id: string; stock_quantity: number }[] = [];

  for (const table of BACKUP_TABLES) counts[table] = backup.data[table].length;

  // Branches first: everything else may point at them.
  const branchIds = new Set(existing.branches.map(b => b.id));
  const branchMap = new Map<string, string>();
  for (const row of backup.data.branches) {
    const id = str(row, 'id');
    const name = str(row, 'branch_name').trim();
    if (!id || !name) { skipped.branches++; continue; }
    branchMap.set(id, id);
    if (branchIds.has(id)) { skipped.branches++; continue; }
    inserts.branches.push({
      id,
      user_id: currentUserId,
      branch_name: name,
      location: nullableStr(row, 'location'),
      created_at: optionalDate(row, 'created_at'),
    });
  }
  const mapBranch = (value: unknown) => {
    if (typeof value !== 'string' || value === '') return null;
    return branchMap.get(value) ?? null;
  };

  // Restaurant tables (sales may point at them)
  const restaurantTableIds = new Set(existing.restaurant_tables.map(t => t.id));
  const restaurantTableMap = new Map<string, string>();
  for (const row of backup.data.restaurant_tables) {
    const id = str(row, 'id');
    const name = str(row, 'name').trim();
    if (!id || !name) { skipped.restaurant_tables++; continue; }
    restaurantTableMap.set(id, id);
    if (restaurantTableIds.has(id)) { skipped.restaurant_tables++; continue; }
    inserts.restaurant_tables.push({
      id,
      user_id: currentUserId,
      name,
      capacity: Math.max(1, Math.trunc(num(row, 'capacity', 4))),
      is_active: row.is_active !== false,
      created_at: optionalDate(row, 'created_at'),
      updated_at: optionalDate(row, 'updated_at'),
    });
  }

  // Customers
  const customerIds = new Set(existing.customers.map(c => c.id));
  const customerMap = new Map<string, string>();
  for (const row of backup.data.customers) {
    const id = str(row, 'id');
    const name = str(row, 'name').trim();
    if (!id || !name) { skipped.customers++; continue; }
    customerMap.set(id, id);
    if (customerIds.has(id)) { skipped.customers++; continue; }
    inserts.customers.push({
      id,
      user_id: currentUserId,
      branch_id: mapBranch(row.branch_id),
      name,
      phone: nullableStr(row, 'phone'),
      email: nullableStr(row, 'email'),
      notes: nullableStr(row, 'notes'),
      created_at: optionalDate(row, 'created_at'),
      updated_at: optionalDate(row, 'updated_at'),
    });
  }

  // Products
  const productIds = new Set(existing.products.map(p => p.id));
  const existingBarcodes = new Map<string, string>();
  for (const p of existing.products) {
    if (p.barcode) existingBarcodes.set(normalizeBarcode(p.barcode), p.id);
  }
  const productMap = new Map<string, string>();
  const stockByProductId = new Map<string, number>();
  for (const row of backup.data.products) {
    const id = str(row, 'id');
    const name = str(row, 'name').trim();
    if (!id || !name) { skipped.products++; continue; }
    if (productIds.has(id)) {
      productMap.set(id, id);
      skipped.products++;
      continue;
    }
    const barcode = nullableStr(row, 'barcode');
    const barcodeKey = barcode ? normalizeBarcode(barcode) : '';
    const byBarcode = barcodeKey ? existingBarcodes.get(barcodeKey) : undefined;
    if (byBarcode) {
      productMap.set(id, byBarcode);
      skipped.products++;
      continue;
    }
    const stock = Math.trunc(num(row, 'stock_quantity', 0));
    inserts.products.push({
      id,
      user_id: currentUserId,
      branch_id: mapBranch(row.branch_id),
      name,
      barcode,
      category: nullableStr(row, 'category'),
      description: nullableStr(row, 'description'),
      image_url: nullableStr(row, 'image_url'),
      price: num(row, 'price', 0),
      cost_price: nullableNum(row, 'cost_price'),
      stock_quantity: stock,
      low_stock_threshold: Math.trunc(num(row, 'low_stock_threshold', 5)),
      expiry_date: nullableStr(row, 'expiry_date'),
      created_at: optionalDate(row, 'created_at'),
      updated_at: optionalDate(row, 'updated_at'),
    });
    productMap.set(id, id);
    stockByProductId.set(id, stock);
    if (barcodeKey) existingBarcodes.set(barcodeKey, id);
  }

  // Appointments (customer/product links remapped when present)
  const appointmentIds = new Set(existing.appointments.map(a => a.id));
  for (const row of backup.data.appointments) {
    const id = str(row, 'id');
    const customerName = str(row, 'customer_name').trim();
    const startsAt = optionalDate(row, 'starts_at');
    if (!id || !customerName || !startsAt) { skipped.appointments++; continue; }
    if (appointmentIds.has(id)) { skipped.appointments++; continue; }
    const status = str(row, 'status');
    inserts.appointments.push({
      id,
      user_id: currentUserId,
      customer_id: typeof row.customer_id === 'string' ? (customerMap.get(row.customer_id) ?? null) : null,
      customer_name: customerName,
      service_name: nullableStr(row, 'service_name'),
      product_id: typeof row.product_id === 'string' ? (productMap.get(row.product_id) ?? null) : null,
      staff_name: nullableStr(row, 'staff_name'),
      starts_at: startsAt,
      duration_minutes: Math.max(1, Math.trunc(num(row, 'duration_minutes', 60))),
      status: status === 'done' || status === 'cancelled' ? status : 'booked',
      notes: nullableStr(row, 'notes'),
      created_at: optionalDate(row, 'created_at'),
      updated_at: optionalDate(row, 'updated_at'),
    });
  }

  // Staff (business_id becomes the new owner)
  const staffIds = new Set(existing.staff.map(s => s.id));
  for (const row of backup.data.staff) {
    const id = str(row, 'id');
    const name = str(row, 'name').trim();
    const email = str(row, 'email').trim();
    if (!id || !name || !email) { skipped.staff++; continue; }
    if (staffIds.has(id)) { skipped.staff++; continue; }
    const role = str(row, 'role');
    inserts.staff.push({
      id,
      user_id: currentUserId,
      business_id: currentUserId,
      name,
      email,
      role: role === 'owner' || role === 'manager' ? role : 'cashier',
      created_at: optionalDate(row, 'created_at'),
    });
  }

  // Expenses
  const expenseIds = new Set(existing.expenses.map(e => e.id));
  for (const row of backup.data.expenses) {
    const id = str(row, 'id');
    const name = str(row, 'name').trim();
    const amount = nullableNum(row, 'amount');
    if (!id || !name || amount === null) { skipped.expenses++; continue; }
    if (expenseIds.has(id)) { skipped.expenses++; continue; }
    inserts.expenses.push({
      id,
      user_id: currentUserId,
      branch_id: mapBranch(row.branch_id),
      name,
      category: nullableStr(row, 'category'),
      amount,
      expense_date: optionalDate(row, 'expense_date'),
      notes: nullableStr(row, 'notes'),
      created_at: optionalDate(row, 'created_at'),
      updated_at: optionalDate(row, 'updated_at'),
    });
  }

  // Sales (inserting them triggers the stock/sales_count side effects,
  // which applyRestore corrects afterwards for newly restored products.)
  const saleIds = new Set(existing.sales.map(s => s.id));
  for (const row of backup.data.sales) {
    const id = str(row, 'id');
    const total = nullableNum(row, 'total_amount');
    const unitPrice = nullableNum(row, 'unit_price');
    if (!id || total === null || unitPrice === null) { skipped.sales++; continue; }
    if (saleIds.has(id)) { skipped.sales++; continue; }
    const productId = typeof row.product_id === 'string' ? productMap.get(row.product_id) : undefined;
    if (!productId) { skipped.sales++; continue; }
    inserts.sales.push({
      id,
      user_id: currentUserId,
      branch_id: mapBranch(row.branch_id),
      customer_id: typeof row.customer_id === 'string' ? (customerMap.get(row.customer_id) ?? null) : null,
      table_id: typeof row.table_id === 'string' ? (restaurantTableMap.get(row.table_id) ?? null) : null,
      product_id: productId,
      quantity: Math.max(1, Math.trunc(num(row, 'quantity', 1))),
      unit_price: unitPrice,
      total_amount: total,
      sale_profit: nullableNum(row, 'sale_profit'),
      payment_method: str(row, 'payment_method').trim() || 'Cash',
      notes: nullableStr(row, 'notes'),
      sale_date: optionalDate(row, 'sale_date'),
      created_at: optionalDate(row, 'created_at'),
    });
    // A newly restored product must end at its backed-up stock level,
    // because each restored sale decremented it again via trigger.
    if (stockByProductId.has(productId)) {
      stockFixes.push({ id: productId, stock_quantity: stockByProductId.get(productId) as number });
    }
  }

  // Stamp each restored row with its backed-up business type (falling back
  // to the module's own type for salon/restaurant records).
  const typeByTableId = {} as Record<BackupTable, Map<string, string>>;
  for (const table of BACKUP_TABLES) {
    const map = new Map<string, string>();
    for (const row of backup.data[table]) {
      const rowId = str(row, 'id');
      const type = normalizeBusinessTypes([row.business_type])[0];
      if (rowId && type) map.set(rowId, type);
    }
    typeByTableId[table] = map;
  }
  for (const table of BACKUP_TABLES) {
    for (const insertRow of inserts[table]) {
      const mapped = typeByTableId[table].get(String(insertRow.id));
      if (mapped) insertRow.business_type = mapped;
      else if (table === 'appointments') insertRow.business_type = 'salon-beauty';
      else if (table === 'restaurant_tables') insertRow.business_type = 'restaurant';
      else if (table === 'sales' && insertRow.table_id) insertRow.business_type = 'restaurant';
    }
  }

  // Free-plan limits are enforced by database triggers; check up front so a
  // restore never half-applies.
  let blockedReason: string | null = null;
  if (plan !== 'premium') {
    const projected = {
      branches: existing.branches.length + inserts.branches.length,
      products: existing.products.length + inserts.products.length,
      sales: existing.sales.length + inserts.sales.length,
    };
    if (projected.branches > 1) {
      blockedReason = `Your free plan allows 1 branch, but this restore would bring you to ${projected.branches}. Upgrade to Premium or restore into a Premium account.`;
    } else if (projected.products > 20) {
      blockedReason = `Your free plan allows 20 products, but this restore would bring you to ${projected.products}. Upgrade to Premium or restore into a Premium account.`;
    } else if (projected.sales > 50) {
      blockedReason = `Your free plan allows 50 sales records, but this restore would bring you to ${projected.sales}. Upgrade to Premium or restore into a Premium account.`;
    }
  }

  return {
    inserts,
    skipped,
    counts,
    stockFixes,
    profileSettings: backup.profile,
    blockedReason,
  };
}

const CHUNK = 200;

async function insertChunked(table: BackupTable, rows: InsertRow[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const client = supabase.from(table) as unknown as {
      insert: (values: InsertRow[]) => PromiseLike<{ error: { message: string } | null }>;
    };
    const { error } = await client.insert(cleanRows(chunk));
    if (error) throw new Error(error.message);
    inserted += chunk.length;
  }
  return inserted;
}

function cleanRows(rows: InsertRow[]): InsertRow[] {
  return rows.map(row => {
    const out: InsertRow = {};
    for (const [key, value] of Object.entries(row)) {
      if (value !== undefined) out[key] = value;
    }
    return out;
  });
}

export async function applyRestore(plan: RestorePlan, userId: string): Promise<Record<BackupTable, number>> {
  if (plan.blockedReason) throw new Error(plan.blockedReason);

  const inserted: Record<BackupTable, number> = {
    branches: await insertChunked('branches', plan.inserts.branches),
    restaurant_tables: await insertChunked('restaurant_tables', plan.inserts.restaurant_tables),
    customers: await insertChunked('customers', plan.inserts.customers),
    products: await insertChunked('products', plan.inserts.products),
    staff: await insertChunked('staff', plan.inserts.staff),
    appointments: await insertChunked('appointments', plan.inserts.appointments),
    expenses: await insertChunked('expenses', plan.inserts.expenses),
    sales: await insertChunked('sales', plan.inserts.sales),
  };

  // Restored sales decremented stock via trigger; put newly restored
  // products back to their backed-up stock levels.
  const seen = new Set<string>();
  for (const fix of plan.stockFixes) {
    if (seen.has(fix.id)) continue;
    seen.add(fix.id);
    const { error } = await supabase
      .from('products')
      .update({ stock_quantity: fix.stock_quantity })
      .eq('id', fix.id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  // The sales_count counter only ever increments via trigger; set it to the
  // real total so merges and restores stay accurate.
  const { count, error: countError } = await supabase
    .from('sales')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (!countError) {
    await supabase.from('profiles').update({ sales_count: count ?? 0 }).eq('user_id', userId);
  }

  if (plan.profileSettings) {
    await supabase.from('profiles').update({
      business_name: plan.profileSettings.business_name,
      whatsapp_number: plan.profileSettings.whatsapp_number,
      whatsapp_reports_enabled: plan.profileSettings.whatsapp_reports_enabled,
      ...(plan.profileSettings.business_types !== null ? { business_types: plan.profileSettings.business_types } : {}),
    }).eq('user_id', userId);
  }

  return inserted;
}

export type SheetRow = Record<string, string | number | null>;

/** Human-readable spreadsheet rows (names instead of IDs, no user_id). */
export function buildSpreadsheetRows(backup: SmartBizBackup): Record<string, SheetRow[]> {
  const branchName = new Map(backup.data.branches.map(r => [str(r, 'id'), str(r, 'branch_name')]));
  const customerName = new Map(backup.data.customers.map(r => [str(r, 'id'), str(r, 'name')]));
  const productName = new Map(backup.data.products.map(r => [str(r, 'id'), str(r, 'name')]));
  const tableName = new Map(backup.data.restaurant_tables.map(r => [str(r, 'id'), str(r, 'name')]));
  const lookup = (map: Map<string, string>, id: unknown) =>
    typeof id === 'string' && id !== '' ? (map.get(id) ?? id) : null;

  return {
    Products: backup.data.products.map(r => ({
      Name: str(r, 'name'),
      Barcode: nullableStr(r, 'barcode'),
      Category: nullableStr(r, 'category'),
      Branch: lookup(branchName, r.branch_id),
      'Selling Price': num(r, 'price', 0),
      'Cost Price': nullableNum(r, 'cost_price'),
      Stock: Math.trunc(num(r, 'stock_quantity', 0)),
      'Low Stock Alert': Math.trunc(num(r, 'low_stock_threshold', 5)),
      'Expiry Date': nullableStr(r, 'expiry_date'),
      Description: nullableStr(r, 'description'),
      'Image URL': nullableStr(r, 'image_url'),
      Created: nullableStr(r, 'created_at'),
      Updated: nullableStr(r, 'updated_at'),
    })),
    Sales: backup.data.sales.map(r => ({
      Date: nullableStr(r, 'sale_date'),
      Product: lookup(productName, r.product_id),
      Quantity: Math.trunc(num(r, 'quantity', 1)),
      'Unit Price': num(r, 'unit_price', 0),
      Total: num(r, 'total_amount', 0),
      Profit: nullableNum(r, 'sale_profit'),
      'Payment Method': nullableStr(r, 'payment_method'),
      Customer: lookup(customerName, r.customer_id),
      Table: lookup(tableName, r.table_id),
      Branch: lookup(branchName, r.branch_id),
      Notes: nullableStr(r, 'notes'),
    })),
    Expenses: backup.data.expenses.map(r => ({
      Date: nullableStr(r, 'expense_date'),
      Name: str(r, 'name'),
      Category: nullableStr(r, 'category'),
      Amount: num(r, 'amount', 0),
      Branch: lookup(branchName, r.branch_id),
      Notes: nullableStr(r, 'notes'),
    })),
    Customers: backup.data.customers.map(r => ({
      Name: str(r, 'name'),
      Phone: nullableStr(r, 'phone'),
      Email: nullableStr(r, 'email'),
      Branch: lookup(branchName, r.branch_id),
      Notes: nullableStr(r, 'notes'),
      Created: nullableStr(r, 'created_at'),
    })),
    Branches: backup.data.branches.map(r => ({
      Name: str(r, 'branch_name'),
      Location: nullableStr(r, 'location'),
      Created: nullableStr(r, 'created_at'),
    })),
    Staff: backup.data.staff.map(r => ({
      Name: str(r, 'name'),
      Email: str(r, 'email'),
      Role: nullableStr(r, 'role'),
      Created: nullableStr(r, 'created_at'),
    })),
    'Restaurant Tables': backup.data.restaurant_tables.map(r => ({
      Name: str(r, 'name'),
      Capacity: Math.trunc(num(r, 'capacity', 4)),
      Active: r.is_active === false ? 'No' : 'Yes',
      Created: nullableStr(r, 'created_at'),
    })),
    Appointments: backup.data.appointments.map(r => ({
      Client: str(r, 'customer_name'),
      Service: nullableStr(r, 'service_name'),
      Staff: nullableStr(r, 'staff_name'),
      Starts: nullableStr(r, 'starts_at'),
      Duration: Math.trunc(num(r, 'duration_minutes', 60)),
      Status: nullableStr(r, 'status'),
      Notes: nullableStr(r, 'notes'),
    })),
  };
}
