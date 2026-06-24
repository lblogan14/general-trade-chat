/**
 * Map `items` through an async `fn` with at most `limit` calls in flight at
 * once, preserving input order in the result. Used to throttle fan-out against
 * rate-limited upstream APIs (Finnhub ~60/min, Alpha Vantage ~25/day) instead of
 * firing every request simultaneously with `Promise.all`.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const max = Math.max(1, Math.min(limit, items.length));
  let next = 0;

  async function worker(): Promise<void> {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i] as T, i);
    }
  }

  await Promise.all(Array.from({ length: max }, () => worker()));
  return results;
}
