type PageResponse<T, E> = {
  data: T[] | null;
  error: E | null;
};

export async function fetchAllPages<T, E = unknown>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResponse<T, E>>,
  pageSize = 500
): Promise<PageResponse<T, E>> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError("pageSize harus bilangan bulat positif");
  }

  const rows: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) return { data: null, error };

    const page = data ?? [];
    if (page.length === 0) return { data: rows, error: null };
    rows.push(...page);
    offset += page.length;
  }
}
