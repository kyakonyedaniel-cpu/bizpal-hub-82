import { describe, expect, it } from 'vitest';
import {
  buildSpreadsheetRows,
  parseBackup,
  planRestore,
  type BackupRow,
  type ExistingSnapshot,
  type SmartBizBackup,
} from '@/lib/backup';

const emptyData = () => ({ branches: [], customers: [], products: [], staff: [], expenses: [], sales: [], restaurant_tables: [], appointments: [] });

const makeBackup = (data: Partial<Record<keyof SmartBizBackup['data'], BackupRow[]>>): SmartBizBackup => ({
  app: 'SmartBiz Manager',
  format: 'smartbiz-backup',
  version: 1,
  exportedAt: '2026-12-23T10:00:00.000Z',
  sourceUserId: 'old-user',
  profile: null,
  data: { ...emptyData(), ...data },
});

const emptyExisting = (): ExistingSnapshot => ({
  branches: [],
  customers: [],
  products: [],
  staff: [],
  expenses: [],
  sales: [],
  restaurant_tables: [],
  appointments: [],
});

describe('parseBackup', () => {
  it('rejects invalid JSON and foreign files', () => {
    expect(() => parseBackup('not json')).toThrow(/not a SmartBiz backup/);
    expect(() => parseBackup(JSON.stringify({ hello: 'world' }))).toThrow(/not created by SmartBiz/);
  });

  it('rejects newer backup versions', () => {
    const text = JSON.stringify({ format: 'smartbiz-backup', version: 99, data: {} });
    expect(() => parseBackup(text)).toThrow(/newer version/);
  });

  it('defaults missing tables to empty lists', () => {
    const backup = parseBackup(JSON.stringify({
      format: 'smartbiz-backup',
      version: 1,
      exportedAt: '2026-12-23T10:00:00.000Z',
      data: { products: [{ id: 'p1', name: 'Sugar' }] },
    }));
    expect(backup.data.products).toHaveLength(1);
    expect(backup.data.sales).toEqual([]);
    expect(backup.profile).toBeNull();
  });
});

describe('planRestore', () => {
  it('maps a barcode-matched product onto the existing product for sales', () => {
    const backup = makeBackup({
      products: [{ id: 'p-new', name: 'Sugar Copy', barcode: '111', price: 5000, stock_quantity: 10 }],
      sales: [
        { id: 's1', product_id: 'p-new', quantity: 2, unit_price: 5000, total_amount: 10000 },
        { id: 's2', product_id: 'p-missing', quantity: 1, unit_price: 100, total_amount: 100 },
      ],
    });
    const existing = emptyExisting();
    existing.products = [{ id: 'p-existing', barcode: '111' }];

    const plan = planRestore(backup, existing, 'current-user', 'premium');

    expect(plan.inserts.products).toHaveLength(0);
    expect(plan.skipped.products).toBe(1);
    expect(plan.inserts.sales).toHaveLength(1);
    expect(plan.inserts.sales[0].product_id).toBe('p-existing');
    expect(plan.skipped.sales).toBe(1);
    expect(plan.stockFixes).toEqual([]);
    expect(plan.blockedReason).toBeNull();
  });

  it('plans stock fixes only for newly restored products', () => {
    const backup = makeBackup({
      products: [{ id: 'p1', name: 'Bread', price: 5000, stock_quantity: 9 }],
      sales: [{ id: 's1', product_id: 'p1', quantity: 2, unit_price: 5000, total_amount: 10000 }],
    });

    const plan = planRestore(backup, emptyExisting(), 'current-user', 'premium');

    expect(plan.inserts.products).toHaveLength(1);
    expect(plan.inserts.products[0].user_id).toBe('current-user');
    expect(plan.stockFixes).toEqual([{ id: 'p1', stock_quantity: 9 }]);
  });

  it('skips records that already exist by id', () => {
    const backup = makeBackup({
      branches: [{ id: 'b1', branch_name: 'Main' }],
      customers: [{ id: 'c1', name: 'Amina', branch_id: 'b1' }],
    });
    const existing = emptyExisting();
    existing.branches = [{ id: 'b1' }];
    existing.customers = [{ id: 'c1' }];

    const plan = planRestore(backup, existing, 'current-user', 'premium');

    expect(plan.inserts.branches).toHaveLength(0);
    expect(plan.inserts.customers).toHaveLength(0);
    expect(plan.skipped.branches).toBe(1);
    expect(plan.skipped.customers).toBe(1);
  });

  it('blocks a restore that would exceed free-plan product limits', () => {
    const backup = makeBackup({
      products: [{ id: 'p-new', name: 'Extra', price: 100, stock_quantity: 1 }],
    });
    const existing = emptyExisting();
    existing.products = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, barcode: null }));

    const plan = planRestore(backup, existing, 'current-user', 'free');

    expect(plan.blockedReason).toMatch(/20 products.*21/);
  });

  it('restores restaurant tables, appointments and sale table links', () => {    const backup = makeBackup({
      restaurant_tables: [{ id: 't1', name: 'Table 1', capacity: 4, is_active: true }],
      customers: [{ id: 'c1', name: 'Amina' }],
      products: [{ id: 'p1', name: 'Pilau', price: 12000, stock_quantity: 20, expiry_date: '2026-12-31' }],
      appointments: [{ id: 'a1', customer_id: 'c1', customer_name: 'Amina', service_name: 'Haircut', starts_at: '2026-12-25T09:00:00Z', duration_minutes: 45, status: 'booked' }],
      sales: [{ id: 's1', product_id: 'p1', table_id: 't1', quantity: 1, unit_price: 12000, total_amount: 12000 }],
    });

    const plan = planRestore(backup, emptyExisting(), 'current-user', 'premium');

    expect(plan.inserts.restaurant_tables).toHaveLength(1);
    expect(plan.inserts.appointments).toHaveLength(1);
    expect(plan.inserts.appointments[0].customer_id).toBe('c1');
    expect(plan.inserts.sales[0].table_id).toBe('t1');
    expect(plan.inserts.products[0].expiry_date).toBe('2026-12-31');
    expect(plan.inserts.sales[0].business_type).toBe('restaurant');
    expect(plan.inserts.appointments[0].business_type).toBe('salon-beauty');
    expect(plan.blockedReason).toBeNull();
  });
});

describe('buildSpreadsheetRows', () => {
  it('uses readable names and never includes user_id', () => {
    const backup = makeBackup({
      branches: [{ id: 'b1', branch_name: 'Kampala' }],
      customers: [{ id: 'c1', name: 'Amina', branch_id: 'b1', user_id: 'someone' }],
      products: [{ id: 'p1', name: 'Sugar', branch_id: 'b1', price: 5000, cost_price: 4000, stock_quantity: 3, user_id: 'someone' }],
      sales: [{ id: 's1', product_id: 'p1', customer_id: 'c1', branch_id: 'b1', quantity: 2, unit_price: 5000, total_amount: 10000, sale_date: '2026-12-01' }],
    });

    const sheets = buildSpreadsheetRows(backup);

    expect(sheets.Products[0]).toMatchObject({ Name: 'Sugar', Branch: 'Kampala' });
    expect(sheets.Sales[0]).toMatchObject({ Product: 'Sugar', Customer: 'Amina', Branch: 'Kampala' });
    const allJson = JSON.stringify(sheets);
    expect(allJson).not.toContain('someone');
    expect(allJson).not.toContain('user_id');
  });
});
