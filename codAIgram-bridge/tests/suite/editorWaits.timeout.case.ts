import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import { PendingEditorWaits } from "@codaigram/bridge-protocol";
import type { WaitTimer } from "@codaigram/bridge-protocol";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "expires waits and cancels their timers on completion, cancellation and disposal",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Use a fixed server timeout with actual expiration, capacity reuse and timer cleanup." }]
  }
};

export function registerEditorWaitTimeoutCase(): void {
    test(TEST_CASE_METADATA.title, async () => {
        const expired: string[] = [];
        let resolveExpired: () => void = noOperation;
        const allExpired: Promise<void> = new Promise((resolve) => { resolveExpired = resolve; });
        const shortTimer: (callback: () => void, delayMs: number) => WaitTimer = shortTimerForTimeoutCase;
        const waits: PendingEditorWaits = new PendingEditorWaits((id) => {
            expired.push(id);
            if (expired.length === 32) resolveExpired();
        }, shortTimer);
        for (let index: number = 0; index < 32; index += 1) waits.add(`wait-${index}`);
        assert.strictEqual(waits.size, 32);
        await Promise.race([
            allExpired,
            new Promise<void>((_resolve, reject) => setTimeout(() => reject(new Error("Timeout callbacks did not fire.")), 1_000))
        ]);
        assert.strictEqual(waits.size, 0);
                const assertionValue1: unknown = new Set(expired).size;
assert.strictEqual(assertionValue1, 32);
        waits.add("wait-0");
                const assertionValue2: unknown = waits.delete("wait-0");
assert.strictEqual(assertionValue2, true);
        waits.add("completed");
                const assertionValue3: unknown = ["completed"];
assert.deepStrictEqual(waits.takeAll(), assertionValue3);
        waits.add("disconnected");
        waits.clear();
        await new Promise<void>((resolve) => setTimeout(resolve, 60));
        assert.strictEqual(expired.length, 32);
        assert.strictEqual(waits.size, 0);
        const raceExpired: string[] = [];
        const timerQueue: QueuedWaitTimers = new QueuedWaitTimers();
        const races: PendingEditorWaits = new PendingEditorWaits((id) => raceExpired.push(id), timerQueue.schedule.bind(timerQueue));
        races.add("reused");
                const assertionValue4: unknown = races.delete("reused");
assert.strictEqual(assertionValue4, true);
        races.add("reused");
        timerQueue.callbacks[0]!();
                const assertionValue5: unknown = races.has("reused");
assert.strictEqual(assertionValue5, true);
        timerQueue.callbacks[1]!();
        timerQueue.callbacks[1]!();
                const assertionValue6: unknown = ["reused"];
assert.deepStrictEqual(raceExpired, assertionValue6);
        assert.strictEqual(races.size, 0);
    });
}

function noOperation(): void {}

function shortTimerForTimeoutCase(callback: () => void, delayMs: number): WaitTimer {
    assert.strictEqual(delayMs, 30_000);
    const timer: NodeJS.Timeout = setTimeout(callback, 20);
    return { dispose: () => clearTimeout(timer) };
}

class QueuedWaitTimers {
    public readonly callbacks: Array<() => void> = [];

    public schedule(callback: () => void, delayMs: number): WaitTimer {
        assert.strictEqual(delayMs, 30_000);
        this.callbacks.push(callback);
        return { dispose: noOperation };
    }
}
