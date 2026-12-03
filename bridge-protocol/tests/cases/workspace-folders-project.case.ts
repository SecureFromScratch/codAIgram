import assert from "node:assert/strict";
import test from "node:test";
import { validateWorkspaceRequest } from "../../dist/workspaceSync.js";
import type { ProtocolTestCaseMetadata } from "../test-case-metadata.js";

export const TEST_CASE_METADATA: ProtocolTestCaseMetadata = {
  title: "workspace folder discovery requires and preserves the current project",
  testType: "internalApi",
  prompt: {
    availability: "available",
    history: [
      { when: "2026/12/02 00:00", text: "Keep workspace folder requests scoped to a required project name." },
    ],
  },
};

export function registerWorkspaceFoldersProjectCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const missingProject: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({ version: 1, type: "workspace_folders", id: "folders" }));
    assert.equal(missingProject.isErr(), true);

    const scoped: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(JSON.stringify({
      version: 1,
      type: "workspace_folders",
      id: "folders-scoped",
      projectName: "project-one",
    }));
    assert.equal(scoped.isOk(), true);
    assert.equal(scoped._unsafeUnwrap().projectName, "project-one");
  });
}
