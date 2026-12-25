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
      if (!folders || folders.length !== 1) assert.fail("The shutdown scenario requires exactly one workspace folder.");
      const resolvedLaunchDirectory: unknown = (await resolveLaunchDirectory())._unsafeUnwrap();
      const expectedResolvedLaunchDirectory: unknown = await fs.realpath(folders[0].uri.fsPath);
      assert.strictEqual(resolvedLaunchDirectory, expectedResolvedLaunchDirectory);
    } else {
      const resolvedLaunchDirectoryError: unknown = (await resolveLaunchDirectory())._unsafeUnwrapErr();
      assert.strictEqual(resolvedLaunchDirectoryError, "no_workspace");
    }
    const first: vscode.Uri = vscode.Uri.file(path.resolve(__dirname, "../../../missing-workspace-first"));
    const second: vscode.Uri = vscode.Uri.file(path.resolve(__dirname, "../../../missing-workspace-second"));
    const resolvedLaunchDirectoryFromError: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([])))._unsafeUnwrapErr();
    assert.strictEqual(resolvedLaunchDirectoryFromError, "no_workspace");
    const ambiguousWorkspaceDirectoryError: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: first }, { uri: second }])))._unsafeUnwrapErr();
    assert.strictEqual(ambiguousWorkspaceDirectoryError, "ambiguous_workspace");
    const remoteWorkspaceDirectoryError: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: vscode.Uri.parse("virtual://host/root") }])))._unsafeUnwrapErr();
    assert.strictEqual(remoteWorkspaceDirectoryError, "unsupported_workspace_uri");
    const singleWorkspaceDirectory: unknown = (await resolveLaunchDirectoryFrom(resolveWorkspaceFolders([{ uri: first }])))._unsafeUnwrapErr();
    assert.strictEqual(singleWorkspaceDirectory, "invalid_workspace_root");
    const projectRoot: string = path.resolve(__dirname, "../../../../");
    const firstWorkspaceRoot: string = path.resolve(__dirname, "../../../");
    const secondWorkspaceRoot: string = path.join(projectRoot, "scanner", "tests", "test-fixtures", "mock-testproject");
    const workspaceRoots: WorkspaceRootsResultT = resolveWorkspaceFolderRoots([
      { uri: vscode.Uri.file(firstWorkspaceRoot) },
      { uri: vscode.Uri.file(secondWorkspaceRoot) }
    ]);
    const resolvedLaunchDirectoryForFrom: unknown = (await resolveLaunchDirectoryForFrom(workspaceRoots, secondWorkspaceRoot))._unsafeUnwrap();
    const expectedResolvedLaunchDirectoryForFrom: unknown = await fs.realpath(secondWorkspaceRoot);
    assert.strictEqual(resolvedLaunchDirectoryForFrom, expectedResolvedLaunchDirectoryForFrom);
    const resolvedLaunchDirectoryForFromError: unknown = (await resolveLaunchDirectoryForFrom(workspaceRoots, path.join(projectRoot, "scanner")))._unsafeUnwrapErr();
    assert.strictEqual(resolvedLaunchDirectoryForFromError, "outside_workspace");
  });
}
