/** Physical keys that are down right now, for the on-screen keyboard. */
export class PressedKeys {
  private keys: ReadonlySet<string> = new Set();
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly get = (): ReadonlySet<string> => this.keys;

  down(code: string): void {
    if (!this.keys.has(code)) this.set(new Set([...this.keys, code]));
  }
  up(code: string): void {
    if (this.keys.has(code)) this.set(new Set([...this.keys].filter((key) => key !== code)));
  }
  clear(): void {
    if (this.keys.size > 0) this.set(new Set());
  }

  private set(keys: ReadonlySet<string>): void {
    this.keys = keys;
    for (const listener of this.listeners) listener();
  }
}
