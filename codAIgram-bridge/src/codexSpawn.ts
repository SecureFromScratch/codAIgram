import { spawn } from "node:child_process";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { err, ok, Result } from "neverthrow";
import type { CodexExecutable } from "./codexDiscovery";
import { createCodexLaunchSpec } from "./codexLaunchSpec";
import type { CodexLaunchSpec, CodexLaunchSpecErrorT } from "./codexLaunchSpec";

export type CodexSpawnErrorT = CodexLaunchSpecErrorT | "spawn_failed";
export type CodexSpawnerT = (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess;
type CodexSpawnStartupStateT = "waiting" | "started";

const defaultSpawner = (command: string, args: readonly string[], options: SpawnOptions): ChildProcess => spawn(command, args, options);

export async function spawnCodexAppServer(executable: CodexExecutable, cwd: string, spawner: CodexSpawnerT = defaultSpawner): Promise<Result<ChildProcess, CodexSpawnErrorT>> {
    const spec: Result<CodexLaunchSpec, CodexLaunchSpecErrorT> = createCodexLaunchSpec(executable, cwd);
    if (spec.isErr()) return err(spec.error);
    const options: SpawnOptions = { cwd: spec.value.cwd, shell: false, stdio: "pipe" };
    const mapSpawnError = (): CodexSpawnErrorT => "spawn_failed";
    const creation: Result<ChildProcess, CodexSpawnErrorT> = Result.fromThrowable((): ChildProcess => spawner(spec.value.command, spec.value.args, options), mapSpawnError)();
    if (creation.isErr()) return err(creation.error);
    const child: ChildProcess = creation.value;
    return new Promise((resolve) => new CodexSpawnStartup(child, resolve).start());
}

class CodexSpawnStartup {
    readonly #child: ChildProcess;
    readonly #resolve: (result: Result<ChildProcess, CodexSpawnErrorT>) => void;
    readonly #onError: (error: Error) => void;
    readonly #onSpawn: () => void;
    readonly #onClose: () => void;
    #startupState: CodexSpawnStartupStateT = "waiting";

    public constructor(child: ChildProcess, resolve: (result: Result<ChildProcess, CodexSpawnErrorT>) => void) {
        this.#child = child;
        this.#resolve = resolve;
        this.#onError = this.handleError.bind(this);
        this.#onSpawn = this.handleSpawn.bind(this);
        this.#onClose = this.handleClose.bind(this);
    }

    public start(): void {
        this.#child.on("error", this.#onError);
        this.#child.once("spawn", this.#onSpawn);
        this.#child.once("close", this.#onClose);
    }

    private handleError(_error: Error): void {
        if (this.#startupState === "started") {
            console.error("Codex App Server process error.");
            return;
        }
        this.#child.removeListener("spawn", this.#onSpawn);
        this.#resolve(err("spawn_failed"));
    }

    private handleSpawn(): void {
        this.#startupState = "started";
        this.#resolve(ok(this.#child));
    }

    private handleClose(): void {
        this.#child.removeListener("error", this.#onError);
    }
}
