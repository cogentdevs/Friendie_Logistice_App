// Public-only normalized Home DTO. Never use this key for customer data.
export const publicHomeKey = ['home', 'latest', 'api'] as const;
export function isPublicHomeQuery(query: { queryKey: readonly unknown[] }) {
  return (
    query.queryKey.length === publicHomeKey.length &&
    publicHomeKey.every((value, index) => query.queryKey[index] === value)
  );
}

// Image refresh only: authenticated Home DTOs are NOT public logout-safe caches.
export function isHomeListingQuery(
  query: { queryKey: readonly unknown[] },
  ownerId: number,
) {
  const key = query.queryKey;
  return (
    isPublicHomeQuery(query) ||
    (key.length === 4 &&
      publicHomeKey.every((value, index) => key[index] === value) &&
      typeof key[3] === 'string' &&
      new RegExp('^user:' + ownerId + ':\\d+$').test(key[3]))
  );
}
