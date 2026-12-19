export const DEFAULT_LEAD_PAGE_SIZE = 6000;
export const LEAD_PAGE_SIZES = [50, 100, 150, 200, 300, 400, 500, 1000, 3000, 6000];

// Fill a screenful even when the Data API caps each response below the requested size.
export async function collectListPage<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null; count: number | null }>,
  start: number,
  size: number,
) {
  const rows: T[] = [];
  let count = 0;
  while (rows.length < size) {
    const from = start + rows.length;
    const result = await read(from, Math.min(from + 999, start + size - 1));
    if (result.error) throw new Error(result.error.message);
    count = result.count ?? count;
    const batch = result.data ?? [];
    rows.push(...batch);
    if (!batch.length || (result.count !== null && start + rows.length >= count)) break;
  }
  return { rows, count };
}