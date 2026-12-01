import assert from "node:assert/strict";
import test from "node:test";
import { validateWorkspaceRequest } from "../dist/workspaceSync.js";

test("workspace folder discovery requires and preserves the current project", async () => {
  const missingProject = await validateWorkspaceRequest(JSON.stringify({
    version: 1,
    type: "workspace_folders",
    id: "folders"
  }));
  assert.equal(missingProject.isErr(), true);

  const scoped = await validateWorkspaceRequest(JSON.stringify({
    version: 1,
    type: "workspace_folders",
    id: "folders-scoped",
    projectName: "project-one"
  }));
  assert.equal(scoped.isOk(), true);
  assert.equal(scoped._unsafeUnwrap().projectName, "project-one");
});

test("scan requests require and preserve the current project", async () => {
  const missingProject = await validateWorkspaceRequest(JSON.stringify({
    version: 1,
    type: "scan/tests",
    id: "scan-missing-project",
    workFolders: ["C:/workspace/project-one"]
  }));
  assert.equal(missingProject.isErr(), true);

  const scoped = await validateWorkspaceRequest(JSON.stringify({
    version: 1,
    type: "scan/tests",
    id: "scan-scoped",
    projectName: "project-one",
    workFolders: ["C:/workspace/project-one"]
  }));
  assert.equal(scoped.isOk(), true);
  assert.equal(scoped._unsafeUnwrap().projectName, "project-one");
});
