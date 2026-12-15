type PageResult<T> = { data: T[] | null; error: { message: string } | null };

export const PAGE_SIZE = 1000;

/**
 * PostgREST (and therefore Supabase) returns at most a limited number of rows
 * per request (1000 by default), so any total built from a single query is
 * silently wrong once the table grows past that limit. This walks the full
 * result set page by page instead.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error('Failed to load page of data:', error.message);
      return rows;
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length === 0) return rows;
    from += page.length;
  }
}
