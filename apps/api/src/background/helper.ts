import { type ChildProcess, fork } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The helper process ended or took too long. Trying again may work. */
export class HelperCrashedError extends Error {}

/** The server is stopping, which says nothing about the job. It has to be done after the restart. */
export class HelperStoppedError extends Error {
  constructor() {
    super("The server is stopping");
  }
}

interface Job {
  message: unknown;
  timeout: number;
  resolve: (answer: unknown) => void;
  reject: (error: Error) => void;
}

type Answer = { ok: true; value: unknown } | { ok: false; error: string };

/** Only what a program needs to run. Helpers open files from strangers, so they get no secrets. */
const SAFE_VARIABLES = [
  "PATH",
  "HOME",
  "TMPDIR",
  "LANG",
  "HTTPS_PROXY",
  "NODE_USE_ENV_PROXY",
  "NODE_EXTRA_CA_CERTS",
];

/**
 * A process for heavy or risky work. It starts with the first job and does one at a time. If it
 * crashes or hangs, only that job fails, never the server.
 */
export class Helper {
  private child: ChildProcess | undefined;
  private current: Job | undefined;
  private readonly waiting: Job[] = [];
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  /** `script` is a module without relative imports, so that Node can also run its source directly. */
  constructor(
    private readonly script: URL,
    private readonly env: Record<string, string> = {},
    /** Ends the process after this long without a job, to give its memory back. */
    private readonly idleTimeout?: number,
    /** Options for Node, such as what the process may do at all. */
    private readonly options: string[] = [],
  ) {}

  call<T>(message: unknown, options: { timeout: number; urgent?: boolean }): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      // Nobody would ever answer, and the server would wait for it instead of ending.
      if (this.stopped) return reject(new HelperStoppedError());
      const job = { message, timeout: options.timeout, resolve: resolve as Job["resolve"], reject };
      if (options.urgent) this.waiting.unshift(job);
      else this.waiting.push(job);
      this.next();
    });
  }

  /** How many jobs there are, with the one it is working on. */
  get length() {
    return this.waiting.length + (this.current ? 1 : 0);
  }

  stop() {
    this.stopped = true;
    this.end(new HelperStoppedError());
    for (const job of this.waiting.splice(0)) job.reject(new HelperStoppedError());
  }

  private next() {
    if (this.current || this.stopped) return;
    clearTimeout(this.timer);
    this.current = this.waiting.shift();
    if (!this.current) {
      if (this.idleTimeout && this.child) {
        this.timer = setTimeout(
          () => this.end(new HelperCrashedError("Idle")),
          this.idleTimeout,
        ).unref();
      }
      return;
    }
    this.child ??= this.start();
    this.child.send(this.current.message as object);
    this.timer = setTimeout(
      () => this.end(new HelperCrashedError("Took too long")),
      this.current.timeout,
    );
  }

  private start() {
    const compiled = fileURLToPath(this.script);
    const path = existsSync(compiled) ? compiled : compiled.replace(/\.js$/, ".ts");
    const inherited = SAFE_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value ? [[name, value]] : [];
    });
    const child = fork(path, {
      env: { ...Object.fromEntries(inherited), ...this.env },
      execArgv: this.options,
      serialization: "advanced",
    });
    child.on("message", (answer) => {
      if (child !== this.child) return;
      const job = this.current;
      this.current = undefined;
      const result = answer as Answer;
      if (result.ok) job?.resolve(result.value);
      else job?.reject(new Error(result.error));
      this.next();
    });
    const lost = () => {
      if (child === this.child) this.end(new HelperCrashedError("Crashed"));
    };
    child.on("exit", lost);
    child.on("error", lost);
    return child;
  }

  private end(reason: Error) {
    clearTimeout(this.timer);
    const { child, current } = this;
    this.child = undefined;
    this.current = undefined;
    child?.kill("SIGKILL");
    current?.reject(reason);
    this.next();
  }
}
