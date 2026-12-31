/** Keeps what was used last, up to so many bytes. */
export class Memory<T> {
  private readonly values = new Map<string, { value: T; size: number }>();
  private total = 0;
  constructor(private readonly limit: number) {}

  get(key: string): T | undefined {
    const found = this.values.get(key);
    if (!found) return undefined;
    this.values.delete(key);
    this.values.set(key, found);
    return found.value;
  }

  set(key: string, value: T, size: number) {
    this.total += size - (this.values.get(key)?.size ?? 0);
    this.values.delete(key);
    this.values.set(key, { value, size });
    for (const [oldest, { size }] of this.values) {
      // The latest one stays, however large it is.
      if (this.total <= this.limit || this.values.size === 1) break;
      this.values.delete(oldest);
      this.total -= size;
    }
  }
}
