import { describe, expect, it } from 'vitest';
import { mergePendingById, sortByTimestamp } from '@/lib/offlineDb';

describe('sortByTimestamp', () => {
  it('orders offline work by when it was made, stably', () => {
    const ops = [
      { ts: 300, label: 'c' },
      { ts: 100, label: 'a1' },
      { ts: 200, label: 'b' },
      { ts: 100, label: 'a2' },
    ];

    expect(sortByTimestamp(ops).map(o => o.label)).toEqual(['a1', 'a2', 'b', 'c']);
  });

  it('keeps an empty list empty', () => {
    expect(sortByTimestamp([])).toEqual([]);
  });
});

describe('mergePendingById', () => {
  it('replaces server rows with their pending versions and appends new ones', () => {
    const server = [
      { id: 'p1', name: 'Sugar', stock_quantity: 10 },
      { id: 'p2', name: 'Bread', stock_quantity: 5 },
    ];
    const pending = [
      { id: 'p1', name: 'Sugar', stock_quantity: 8 },
      { id: 'p3', name: 'Tea', stock_quantity: 2 },
    ];

    const merged = mergePendingById(server, pending);

    expect(merged).toHaveLength(3);
    expect(merged.find(r => r.id === 'p1')?.stock_quantity).toBe(8);
    expect(merged.find(r => r.id === 'p3')?.name).toBe('Tea');
  });

  it('ignores pending records without a string id', () => {
    const merged = mergePendingById([{ id: 'p1', name: 'Sugar' }], [{ name: 'No id' }, { id: 42 }]);
    expect(merged).toHaveLength(1);
  });
});
