export type CustomerListCustomer = {
  id: string;
  name: string;
  phone_masked: string | null;
  phone: string | null;
};

export type CustomerListLedgerEntry = {
  id: string;
  customer_id: string;
  type: "debt" | "payment";
  amount: number | string;
  note: string;
  created_at: string;
};

export function buildCustomerList(
  customers: CustomerListCustomer[],
  entries: CustomerListLedgerEntry[],
  options: {
    page: number;
    pageSize: number;
    search: string;
    filter: "all" | "debt" | "paid";
  }
) {
  const balances = new Map<string, number>();
  const recentEntries = new Map<
    string,
    CustomerListLedgerEntry[]
  >();

  for (const entry of entries) {
    const amount = Number(entry.amount);
    balances.set(
      entry.customer_id,
      (balances.get(entry.customer_id) ?? 0) +
        (entry.type === "debt" ? amount : -amount)
    );

    const recent = recentEntries.get(entry.customer_id) ?? [];
    if (recent.length < 5) {
      recent.push(entry);
      recentEntries.set(entry.customer_id, recent);
    }
  }

  const totalReceivable = customers.reduce(
    (total, customer) =>
      total + Math.max(0, balances.get(customer.id) ?? 0),
    0
  );
  const normalizedSearch = options.search.toLocaleLowerCase();
  const filtered = customers
    .map((customer) => {
      const balance = balances.get(customer.id) ?? 0;
      return {
        _id: customer.id,
        name: customer.name,
        phoneMasked: customer.phone_masked ?? undefined,
        phone: customer.phone ?? undefined,
        balance,
        recentEntries: (recentEntries.get(customer.id) ?? []).map((entry) => ({
          type: entry.type,
          amount: Number(entry.amount),
          note: entry.note,
          createdAt: entry.created_at,
        })),
      };
    })
    .filter((customer) => {
      if (
        normalizedSearch &&
        !customer.name.toLocaleLowerCase().includes(normalizedSearch)
      ) {
        return false;
      }
      if (options.filter === "debt") return customer.balance > 0;
      if (options.filter === "paid") return customer.balance <= 0;
      return true;
    })
    .sort(
      (left, right) =>
        left.name.localeCompare(right.name) || left._id.localeCompare(right._id)
    );

  const start = (options.page - 1) * options.pageSize;
  return {
    customers: filtered.slice(start, start + options.pageSize),
    page: options.page,
    pageSize: options.pageSize,
    total: filtered.length,
    totalPages: Math.ceil(filtered.length / options.pageSize),
    totalReceivable,
  };
}
