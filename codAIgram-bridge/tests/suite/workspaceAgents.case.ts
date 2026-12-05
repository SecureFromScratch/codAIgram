import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as vscode from "vscode";
import { configuredAgentsForWorkspaceFolder } from "../../src/extension";
import type { BridgeApi } from "./extension.helpers";
import type { TestCaseMetadata } from "../testCaseMetadata";
import type { WorkspaceFolderInfo } from "@codaigram/bridge-protocol";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "reports configured coding agents for workspace folders",
  testType: 'internalApi',
  prompt: {
    availability: "unavailable",
    reason: "Workspace agent configuration metadata does not require a prompt.",
    history: []
  }
};

export function registerWorkspaceAgentsCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const temporaryRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_TEMP_DIRECTORY;
    assert.ok(temporaryRoot, "The integration runner must provide its temporary directory.");
    const temporaryFolder: string = await fs.mkdtemp(path.join(temporaryRoot, "agents-"));
    try {
      await Promise.all([
        fs.writeFile(path.join(temporaryFolder, "AGENTS.md"), "codex", "utf8"),
        fs.writeFile(path.join(temporaryFolder, "CLAUDE.md"), "claude", "utf8"),
        fs.writeFile(path.join(temporaryFolder, "AGENT.md"), "grok", "utf8")
      ]);
      const configuredAgents: readonly string[] = configuredAgentsForWorkspaceFolder({ uri: vscode.Uri.file(temporaryFolder) });
      const expectedConfiguredAgents: readonly string[] = ["codex", "claude", "grok"];
      assert.deepStrictEqual(configuredAgents, expectedConfiguredAgents);
      const workspaceFolders: readonly WorkspaceFolderInfo[] = getApi().getWorkspaceFolders("mock-project");
      workspaceFolders.forEach((folder: WorkspaceFolderInfo): void => {
        const folderAgentsAreArray: boolean = Array.isArray(folder.configuredAgents);
        assert.ok(folderAgentsAreArray);
      });
    } finally {
      await fs.rm(temporaryFolder, { recursive: true, force: true });
    }
  });
}
