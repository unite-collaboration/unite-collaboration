/**
 * Runs `step` until it reports that nothing is left, then again after `wake` or a pause. What has to
 * be done is always read from the database, so a restart neither loses nor repeats anything.
 */
export class Loop {
  private running: Promise<void> | undefined;
  private again = false;
  private stopped = false;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly name: string,
    /** Returns true if there may be more to do right away. */
    private readonly step: () => Promise<boolean>,
    private readonly pause: number,
  ) {}

  wake = () => {
    if (this.stopped) return;
    if (this.running) {
      this.again = true;
      return;
    }
    clearTimeout(this.timer);
    this.running = this.run().finally(() => {
      this.running = undefined;
      if (this.stopped) return;
      if (this.again) this.wake();
      else this.timer = setTimeout(this.wake, this.pause).unref();
    });
  };

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private async run() {
    this.again = false;
    try {
      while (!this.stopped && (await this.step())) this.again = false;
    } catch (error) {
      // Usually the database, S3 or another server being away for a while. The next round tries again.
      this.again = false;
      if (!this.stopped)
        console.error(`${this.name}:`, error instanceof Error ? error.message : error);
    }
  }
}
