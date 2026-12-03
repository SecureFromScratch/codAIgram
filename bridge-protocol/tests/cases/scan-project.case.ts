import assert from "node:assert/strict";
import test from "node:test";
import { validateWorkspaceRequest } from "../../dist/workspaceSync.js";
import type { ProtocolTestCaseMetadata } from "../test-case-metadata.js";

export const TEST_CASE_METADATA: ProtocolTestCaseMetadata = {
  title: "scan requests require and preserve the current project",
  testType: "internalApi",
  prompt: {
    availability: "available",
    history: [
      { when: "2026/12/02 00:00", text: "Require scan requests to include their project name and preserve that scope." },
    ],
  },
};

export function registerScanProjectCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const missingProject: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({
      version: 1,
      type: "scan/tests",
      id: "scan-missing-project",
      workFolders: ["C:/workspace/project-one"],
    }));
    assert.equal(missingProject.isErr(), true);

    const scoped: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({
      version: 1,
      type: "scan/tests",
      id: "scan-scoped",
      projectName: "project-one",
      workFolders: ["C:/workspace/project-one"],
    }));
    assert.equal(scoped.isOk(), true);
    assert.equal(scoped._unsafeUnwrap().projectName, "project-one");
  });
}
