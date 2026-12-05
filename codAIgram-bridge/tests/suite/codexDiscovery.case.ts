import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { discoverCodexExecutable, discoverCodexInPath, probeExecutable } from "../../src/codexDiscovery";
import type { DiscoveryPlatformT } from "../../src/codexDiscovery";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "discovers a usable Codex executable without invoking it",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Discover Codex from PATH with portable executable and launcher handling." }]
  }
};

export function registerCodexDiscoveryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const temporaryRoot: string = await fs.mkdtemp(path.resolve(__dirname, "../../../codex-discovery-test-"));
    try {
      const first: string = path.join(temporaryRoot, "first");
      const second: string = path.join(temporaryRoot, "second");
      const windows: boolean = process.platform === "win32";
      const executable: string = path.join(second, windows ? "codex.EXE" : "codex");
      await fs.mkdir(first);
      await fs.mkdir(second);
      await fs.mkdir(path.join(first, windows ? "codex.EXE" : "codex"));
      await fs.writeFile(executable, "executable fixture", { mode: 0o755 });
      const platform: DiscoveryPlatformT = windows ? "windows" : "posix";
      const discoveredCodex: unknown = (await discoverCodexInPath([first, second].join(path.delimiter), platform, ".EXE", probeExecutable))._unsafeUnwrap();
      const expectedDiscoveredCodex: unknown = { path: executable, kind: "native" };
      assert.deepStrictEqual(discoveredCodex, expectedDiscoveredCodex);
      const discoveryError: unknown = (await discoverCodexInPath("relative::.", "posix", "", probeExecutable))._unsafeUnwrapErr();
      assert.strictEqual(discoveryError, "invalid_path");
      const missingPathDiscoveryError: unknown = (await discoverCodexInPath(first, platform, ".EXE", probeExecutable))._unsafeUnwrapErr();
      assert.strictEqual(missingPathDiscoveryError, "not_found");
      const codexFoundInAdditionalPath: unknown = (await discoverCodexInPath(first, platform, windows ? ".EXE" : "", probeExecutable, [second]))._unsafeUnwrap();
      const expectedNativeCodexInAdditionalPath: unknown = { path: executable, kind: "native" };
      assert.deepStrictEqual(
        codexFoundInAdditionalPath,
        expectedNativeCodexInAdditionalPath
      );
      const orderedProbe = async (candidate: string): Promise<boolean> => candidate === executable;
      const codexFoundByOrderedProbe: unknown = (await discoverCodexInPath([first, second].join(path.delimiter), platform, ".EXE", orderedProbe))._unsafeUnwrap();
      const isExecutable: unknown = { path: executable, kind: "native" };
      assert.deepStrictEqual(codexFoundByOrderedProbe, isExecutable);
      if (!windows) {
        const nonExecutable: string = path.join(temporaryRoot, "non-executable");
        await fs.writeFile(nonExecutable, "fixture", { mode: 0o644 });
        const status: Stats = await fs.stat(nonExecutable);
        if ((status.mode & 0o111) === 0) {
          const executableProbeResult: boolean = await probeExecutable(nonExecutable, true);
          assert.strictEqual(executableProbeResult, false);
        }
      }
      const windowsProbe = async (candidate: string): Promise<boolean> => candidate.toLowerCase() === "c:\\tools\\codex.cmd";
      const windowsCommandLauncher: unknown = (await discoverCodexInPath(".;C:\\tools", "windows", ".EXE;.CMD;.BAT", windowsProbe))._unsafeUnwrap();
      const expectedWindowsCommandLauncher: unknown = { path: "C:\\tools\\codex.CMD", kind: "command_script" };
      assert.deepStrictEqual(windowsCommandLauncher, expectedWindowsCommandLauncher);
      const actual: Awaited<ReturnType<typeof discoverCodexExecutable>> = await discoverCodexExecutable();
      if (actual.isOk()) {
        const discoveredExecutableIsAvailable: boolean = await probeExecutable(actual.value.path, !windows);
        assert.ok(discoveredExecutableIsAvailable);
      }
    } finally {
      await fs.rm(temporaryRoot, { recursive: true, force: true });
    }
  });
}
