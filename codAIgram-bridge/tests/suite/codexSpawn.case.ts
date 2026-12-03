import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as path from "node:path";
import { EventEmitter } from "node:events";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { spawnCodexAppServer } from "../../src/codexSpawn";
import type { CodexSpawnerT } from "../../src/codexSpawn";
import type { CodexExecutable } from "../../src/codexDiscovery";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "spawns the fixed Codex specification and reports startup failures",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Spawn a fixed Codex app server spec with explicit cwd and piped stdio; report spawn failures." }]
  }
};

export function registerCodexSpawnCase(): void {
    test(TEST_CASE_METADATA.title, async () => {
        const executable: CodexExecutable = { path: path.resolve("codex"), kind: "native" };
        const cwd: string = path.resolve("workspace");
        const child: ChildProcess = new EventEmitter() as ChildProcess;
        const spawnState: SpawnTestState = { status: "not-called" };
        const spawner: CodexSpawnerT = runExpectedSpawn.bind(executable, executable, cwd, child, spawnState);
        const pending: ReturnType<typeof spawnCodexAppServer> = spawnCodexAppServer(executable, cwd, spawner);
        let settled: boolean = false;
        void pending.then(() => { settled = true; });
        await Promise.resolve();
        assert.strictEqual(settled, false);
        child.emit("spawn");
        const success: Awaited<ReturnType<typeof spawnCodexAppServer>> = await pending;
        assert.strictEqual(spawnState.status, "called");
        assert.strictEqual(success._unsafeUnwrap(), child);
        const syncFailure = (): ChildProcess => JSON.parse("{") as ChildProcess;
                const assertionValue1: unknown = (await spawnCodexAppServer(executable, cwd, syncFailure))._unsafeUnwrapErr();
assert.strictEqual(assertionValue1, "spawn_failed");
        const asyncFailure: () => ChildProcess = spawnAsyncFailure;
                const assertionValue2: unknown = (await spawnCodexAppServer(executable, cwd, asyncFailure))._unsafeUnwrapErr();
assert.strictEqual(assertionValue2, "spawn_failed");
        spawnState.status = "not-called";
                const assertionValue3: unknown = (await spawnCodexAppServer({ path: executable.path, kind: "command_script" }, cwd, spawner))._unsafeUnwrapErr();
assert.strictEqual(assertionValue3, "unsupported_launcher");
        assert.strictEqual(spawnState.status, "not-called");
    });
}

interface SpawnTestState {
    status: "not-called" | "called";
}

function runExpectedSpawn(executable: CodexExecutable, cwd: string, child: ChildProcess, state: SpawnTestState, command: string, args: readonly string[], options: SpawnOptions): ChildProcess {
    state.status = "called";
    assert.strictEqual(command, executable.path);
        const assertionValue4: unknown = ["app-server", "--listen", "stdio://", "-c", 'sandbox_mode="read-only"', "-c", 'approval_policy="on-request"'];
assert.deepStrictEqual(args, assertionValue4);
        const assertionValue5: unknown = { cwd, shell: false, stdio: "pipe" };
assert.deepStrictEqual(options, assertionValue5);
    return child;
}

function spawnAsyncFailure(): ChildProcess {
    const failing: ChildProcess = new EventEmitter() as ChildProcess;
    process.nextTick(() => failing.emit("error", new Error("asynchronous spawn failure")));
    return failing;
}

