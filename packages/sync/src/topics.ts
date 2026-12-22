type Listener = () => void;

/** Who wants to hear about what. Changes are collected and then told once. */
export class Topics {
  private readonly listeners = new Map<string, Set<Listener>>();
  private touched = new Set<string>();
  private allTouched = false;

  subscribe(topic: string, listener: Listener): () => void {
    const listeners = this.listeners.get(topic) ?? new Set();
    this.listeners.set(topic, listeners);
    // Wrapped, so that the same function can be there twice.
    const entry = () => listener();
    listeners.add(entry);
    return () => {
      listeners.delete(entry);
      if (!listeners.size && this.listeners.get(topic) === listeners) this.listeners.delete(topic);
    };
  }

  touch(topic: string) {
    this.touched.add(topic);
  }

  touchAll() {
    this.allTouched = true;
  }

  flush() {
    const topics = this.allTouched ? [...this.listeners.keys()] : [...this.touched, "everything"];
    this.touched = new Set();
    this.allTouched = false;
    const listeners = new Set(topics.flatMap((topic) => [...(this.listeners.get(topic) ?? [])]));
    for (const listener of listeners) listener();
  }
}
