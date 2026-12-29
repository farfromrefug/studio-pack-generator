import { app } from "./app.svelte";
import { api, onGeneratorEvents } from "./api";
import { initialProgress, reduceProgress, type ProgressState } from "./progress";

export type RunStatus = "running" | "done" | "failed" | "cancelled";

export type Run = {
  id: string;
  config: string;
  status: RunStatus;
  startedAt: number;
  progress: ProgressState;
  log: { stream: "stdout" | "stderr"; line: string }[];
  error: string | null;
};

const MAX_LOG_LINES = 4000;

class Runs {
  list = $state<Run[]>([]);
  private cancelled = new Set<string>();
  private started = false;

  get active(): Run[] {
    return this.list.filter((r) => r.status === "running");
  }

  forConfig(config: string): Run | undefined {
    return this.list.find((r) => r.config === config);
  }

  async listen() {
    if (this.started) return;
    this.started = true;
    await onGeneratorEvents({
      log: ({ runId, stream, line }) => {
        const run = this.get(runId);
        if (!run) return;
        run.log.push({ stream, line });
        if (run.log.length > MAX_LOG_LINES) run.log.splice(0, run.log.length - MAX_LOG_LINES);
      },
      progress: ({ runId, event }) => {
        const run = this.get(runId);
        if (!run) return;
        run.progress = reduceProgress(run.progress, event);
        // the zip exists : the config is marked as made, even if the run fails later
        if (event.type === "zip") {
          api.recordPacks(run.config, [event.path]).then(() => app.refreshMadePacks()).catch(() => {});
        }
      },
      exit: ({ runId, code, error }) => {
        const run = this.get(runId);
        if (!run) return;
        if (this.cancelled.delete(runId)) run.status = "cancelled";
        else if (code === 0 && !error) run.status = "done";
        else {
          run.status = "failed";
          run.error = error ?? `The generator exited with the code ${code}`;
        }
      },
    });
  }

  private get(id: string): Run | undefined {
    return this.list.find((r) => r.id === id);
  }

  async start(config: string, redo: string[] = []): Promise<Run> {
    await this.listen();
    const id = crypto.randomUUID();
    this.list.unshift({
      id,
      config,
      status: "running",
      startedAt: Date.now(),
      progress: initialProgress,
      log: [],
      error: null,
    });
    const run = this.get(id)!;
    try {
      await api.runGenerator(config, id, redo);
    } catch (e) {
      run.status = "failed";
      run.error = String(e);
    }
    return run;
  }

  async cancel(id: string) {
    this.cancelled.add(id);
    await api.cancelRun(id);
  }

  clearFinished() {
    this.list = this.list.filter((r) => r.status === "running");
  }
}

export const runs = new Runs();
