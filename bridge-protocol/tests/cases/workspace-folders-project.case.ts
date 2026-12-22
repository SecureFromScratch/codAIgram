import assert from "node:assert/strict";
import test from "node:test";
import { validateWorkspaceRequest } from "../../dist/workspaceSync.js";
import type { ProtocolTestCaseMetadata } from "../test-case-metadata.js";

export const TEST_CASE_METADATA: ProtocolTestCaseMetadata = {
  title: "workspace folder discovery requires the project and its scanned folder paths",
  testType: "internalApi",
  prompt: {
    availability: "available",
    history: [
      { when: "2026/12/07 00:00", text: "Require workspace folder requests to include scanner component names so the bridge can return only scanned folders for the selected project." },
      { when: "2026/12/08 00:00", text: "Filter bridge workspace results by the exact paths recorded by scanner, including nested scanned project folders, rather than by component basenames." },
    ],
  },
};

export function registerWorkspaceFoldersProjectCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const missingProject: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({ version: 1, type: "workspace_folders", id: "folders" }));
    assert.equal(missingProject.isErr(), true);
    const missingScannedPaths: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({
      version: 1,
      type: "workspace_folders",
      id: "folders-no-scan-paths",
      projectName: "project-one",
    }));
    assert.equal(missingScannedPaths.isErr(), true);

    const scoped: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({
      version: 1,
      type: "workspace_folders",
      id: "folders-scoped",
      projectName: "project-one",
      scannedFolderPaths: ["C:/workspace/client", "C:/workspace/shared"],
    }));
    assert.equal(scoped.isOk(), true);
    assert.equal(scoped._unsafeUnwrap().projectName, "project-one");
    assert.deepEqual(scoped._unsafeUnwrap().scannedFolderPaths, ["C:/workspace/client", "C:/workspace/shared"]);
  });
}
