import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as vscode from "vscode";
import { resolveWorkspaceFolderRoots, resolveWorkspaceFolders } from "../../src/workspaceRoot";
import { resolveLaunchDirectory, resolveLaunchDirectoryForFrom, resolveLaunchDirectoryFrom } from "../../src/launchDirectory";
import type { Result } from "neverthrow";
import type { WorkspaceRootErrorT } from "../../src/workspaceRoot";
import type { WorkspaceFoldersT } from "../../src/workspaceFolders";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "resolves an existing active workspace as the canonical launch directory",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 00:00", text: "Compose active workspace resolution and canonical working-directory validation." },
      { when: "2026/11/23 09:35", text: "Allow explicit cwd and additional workFolders to resolve within any folder in a multi-root VS Code workspace, while rejecting paths outside all workspace roots." }
    ]
  }
};

type WorkspaceRootsResultT = Result<readonly string[], WorkspaceRootErrorT>;

export function registerLaunchDirectoryCase(): void {
    test(TEST_CASE_METADATA.title, async () => {
        if (process.env.CODAIGRAM_BRIDGE_SCENARIO === "shutdown") {
            const folders: WorkspaceFoldersT = vscode.workspace.workspaceFolders;
                        const assertionValue1: unknown = folders && folders.length === 1;
assert.ok(assertionValue1);
                        const assertionValue2: unknown = (await resolveLaunchDirectory())._unsafeUnwrap();
const assertionValue3: unknown = await fs.realpath(folders[0].uri.fsPath);
assert.strictEqual(assertionValue2, assertionValue3);
        } else {
                        const assertionValue4: unknown = (await resolveLaunchDirectory())._unsafeUnwrapErr();
assert.strictEqual(assertionValue4, "no_workspace");
        }
        const first: vscode.Uri = vscode.Uri.file(path.resolve(__dirname, "../../../missing-workspace-first"));
        const second: vscode.Uri = vscode.Uri.file(path.resolve(__dirname, "../../../missing-workspace-second"));
                const assertionValue5: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([])))._unsafeUnwrapErr();
assert.strictEqual(assertionValue5, "no_workspace");
                const assertionValue6: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: first }, { uri: second }])))._unsafeUnwrapErr();
assert.strictEqual(assertionValue6, "ambiguous_workspace");
                const assertionValue7: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: vscode.Uri.parse("virtual://host/root") }])))._unsafeUnwrapErr();
assert.strictEqual(assertionValue7, "unsupported_workspace_uri");
                const assertionValue8: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: first }])))._unsafeUnwrapErr();
assert.strictEqual(assertionValue8, "invalid_workspace_root");
        const projectRoot: string = path.resolve(__dirname, "../../../../");
        const firstWorkspaceRoot: string = path.resolve(__dirname, "../../../");
        const secondWorkspaceRoot: string = path.join(projectRoot, "scanner", "mock-testproject");
        const workspaceRoots: WorkspaceRootsResultT = resolveWorkspaceFolderRoots([
          { uri: vscode.Uri.file(firstWorkspaceRoot) },
          { uri: vscode.Uri.file(secondWorkspaceRoot) }
        ]);
                const assertionValue9: unknown = (await resolveLaunchDirectoryForFrom(workspaceRoots, secondWorkspaceRoot))._unsafeUnwrap();
const assertionValue10: unknown = await fs.realpath(secondWorkspaceRoot);
assert.strictEqual(assertionValue9, assertionValue10);
                const assertionValue11: unknown = (await resolveLaunchDirectoryForFrom(workspaceRoots, path.join(projectRoot, "scanner")))._unsafeUnwrapErr();
assert.strictEqual(assertionValue11, "outside_workspace");
    });
}
