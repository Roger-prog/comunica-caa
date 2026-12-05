type Preferences = { favorites: string[]; rate: number };
// Absolute values make retries after a lost response idempotent. The server's
// expected version guards the interval between reading and applying the merge.
export function merge<T extends Preferences>(
  base: Preferences,
  local: Preferences,
  remote: T,
): T | null {
  const equal = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const result = { ...remote };
  for (const field of ["favorites", "rate"] as const) {
    if (equal(base[field], local[field])) continue;
    if (
      !equal(remote[field], base[field]) &&
      !equal(remote[field], local[field])
    )
      return null;
    Object.assign(result, { [field]: local[field] });
  }
  return result;
}
