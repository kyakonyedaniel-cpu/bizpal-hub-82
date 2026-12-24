import { describe, expect, it } from 'vitest';
import { businessTypeLabels, normalizeBusinessTypes, quickActionsFor, resolveActiveBusiness } from '@/lib/businessTypes';

describe('normalizeBusinessTypes', () => {
  it('keeps known ids, drops unknowns and duplicates', () => {
    expect(normalizeBusinessTypes(['pharmacy', 'bogus', 'pharmacy', 'retail-shop', 42, null])).toEqual([
      'pharmacy',
      'retail-shop',
    ]);
  });

  it('returns an empty list for non-array input', () => {
    expect(normalizeBusinessTypes(undefined)).toEqual([]);
    expect(normalizeBusinessTypes('pharmacy')).toEqual([]);
  });
});

describe('businessTypeLabels', () => {
  it('maps ids to readable labels in order', () => {
    expect(businessTypeLabels(['salon-beauty', 'retail-shop'])).toEqual(['Salon & beauty', 'Retail shop']);
  });
});

describe('quickActionsFor', () => {
  it('uses the first matching business type', () => {
    const actions = quickActionsFor(['pharmacy', 'retail-shop']);
    expect(actions[0].href).toBe('/inventory');
    expect(actions.map(a => a.label)).toContain('Medicines (Inventory)');
  });

  it('skips types without specific actions (e.g. other)', () => {
    const actions = quickActionsFor(['other', 'restaurant']);
    expect(actions[0].href).toBe('/restaurant');
    expect(actions.map(a => a.href)).toContain('/expenses');
  });

  it('falls back to generic actions when nothing is selected', () => {
    expect(quickActionsFor([]).map(a => a.href)).toEqual(['/pos', '/inventory', '/sales']);
    expect(quickActionsFor(['other']).map(a => a.href)).toEqual(['/pos', '/inventory', '/sales']);
  });
});

describe('resolveActiveBusiness', () => {
  it('keeps a saved business that is still selected', () => {
    expect(resolveActiveBusiness('pharmacy', ['retail-shop', 'pharmacy'])).toBe('pharmacy');
  });

  it('falls back to all-businesses for stale or missing selections', () => {
    expect(resolveActiveBusiness('pharmacy', ['supermarket'])).toBeNull();
    expect(resolveActiveBusiness(null, ['pharmacy'])).toBeNull();
    expect(resolveActiveBusiness('bogus', ['pharmacy'])).toBeNull();
  });
});
