import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as path from "node:path";
import { createCodexLaunchSpec } from "../../src/codexLaunchSpec";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "builds a fixed read-only stdio Codex launch specification",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Specify a native Codex app server launch with read-only sandbox and approval on request." }]
  }
};

export function registerCodexLaunchSpecCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const executable: string = path.resolve("fixture path", "codex");
    const cwd: string = path.resolve("workspace path");
    const codexLaunchSpec: unknown = createCodexLaunchSpec({ path: executable, kind: "native" }, cwd)._unsafeUnwrap();
    const expectedCodexLaunchSpec: unknown = {
      command: executable,
      args: ["app-server", "--listen", "stdio://", "-c", 'sandbox_mode="read-only"', "-c", 'approval_policy="on-request"'],
      cwd
    };
    assert.deepStrictEqual(codexLaunchSpec, expectedCodexLaunchSpec);
    const launchSpecError: unknown = createCodexLaunchSpec({ path: executable, kind: "command_script" }, cwd)._unsafeUnwrapErr();
    assert.strictEqual(launchSpecError, "unsupported_launcher");
    const relativeExecutablePathError: unknown = createCodexLaunchSpec({ path: "codex", kind: "native" }, cwd)._unsafeUnwrapErr();
    assert.strictEqual(relativeExecutablePathError, "invalid_executable_path");
    const relativeWorkingDirectoryError: unknown = createCodexLaunchSpec({ path: executable, kind: "native" }, "relative")._unsafeUnwrapErr();
    assert.strictEqual(relativeWorkingDirectoryError, "invalid_working_directory");
    const nullByteExecutablePathError: unknown = createCodexLaunchSpec({ path: `${executable}\0`, kind: "native" }, cwd)._unsafeUnwrapErr();
    assert.strictEqual(nullByteExecutablePathError, "invalid_executable_path");
    const nullByteWorkingDirectoryError: unknown = createCodexLaunchSpec({ path: executable, kind: "native" }, `${cwd}\0`)._unsafeUnwrapErr();
    assert.strictEqual(nullByteWorkingDirectoryError, "invalid_working_directory");
  });
}
