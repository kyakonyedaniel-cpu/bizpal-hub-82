import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages, PAGE_SIZE } from '@/lib/fetchAllPages';

const range = (count: number, offset = 0) => Array.from({ length: count }, (_, i) => ({ id: offset + i }));

describe('fetchAllPages', () => {
  it('collects every row across multiple pages', async () => {
    const source = range(2500);
    const requested: Array<[number, number]> = [];
    const fetchPage = vi.fn(async (from: number, to: number) => {
      requested.push([from, to]);
      return { data: source.slice(from, to + 1), error: null };
    });

    const rows = await fetchAllPages(fetchPage);

    expect(rows).toHaveLength(2500);
    expect(rows[2499]).toEqual({ id: 2499 });
    // 3 full pages plus the empty page that proves the end was reached
    expect(requested).toHaveLength(4);
    expect(requested[0]).toEqual([0, PAGE_SIZE - 1]);
  });

  it('keeps paging when the server caps rows below the page size', async () => {
    const source = range(1200);
    const serverCap = 500;
    const fetchPage = vi.fn(async (from: number, to: number) => {
      const end = Math.min(to + 1, from + serverCap);
      return { data: source.slice(from, end), error: null };
    });

    const rows = await fetchAllPages(fetchPage);

    expect(rows).toHaveLength(1200);
    expect(new Set(rows.map(r => r.id)).size).toBe(1200);
  });

  it('returns the rows collected so far when a page fails', async () => {
    const source = range(1500);
    const fetchPage = vi.fn(async (from: number, to: number) => {
      if (from >= PAGE_SIZE) return { data: null, error: { message: 'network down' } };
      return { data: source.slice(from, to + 1), error: null };
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const rows = await fetchAllPages(fetchPage);

    expect(rows).toHaveLength(1000);
    expect(errorSpy).toHaveBeenCalledWith('Failed to load page of data:', 'network down');
    errorSpy.mockRestore();
  });

  it('returns an empty array for an empty table', async () => {
    const fetchPage = vi.fn(async () => ({ data: [], error: null }));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
