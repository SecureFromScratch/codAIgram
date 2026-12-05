import * as assert from "node:assert";
import { isChatPromptRequest, validateWorkspaceRequest } from "@codaigram/bridge-protocol";
import type { WorkspaceSyncRequest } from "@codaigram/bridge-protocol";
import type { TestCaseMetadata } from "../testCaseMetadata";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "validates workspace sync timestamps without weakening request shape checks",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/19 00:00", text: "Carry a workspace sync timestamp through strict request validation." },
      { when: "2026/11/23 09:35", text: "Require chat requests to include cwd and workFolders, and update valid and invalid request cases accordingly." }
    ]
  }
};

export function registerWorkspaceSyncCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const synchronizedChat: object = {
      version: 1,
      type: "chat",
      id: "one",
      syncTimestamp: 5,
      prompt: "Inspect the project",
      cwd: "C:\\workspace",
      workFolders: [],
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const validatedChat: WorkspaceSyncRequest = (await validateWorkspaceRequest(JSON.stringify(synchronizedChat)))._unsafeUnwrap();
    assert.ok(isChatPromptRequest(validatedChat));
    const expectedValidatedChatResult: unknown = {
      type: "chat",
      id: "one",
      syncTimestamp: 5,
      prompt: "Inspect the project",
      cwd: "C:\\workspace",
      workFolders: [],
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    assert.deepStrictEqual(validatedChat, expectedValidatedChatResult);
    const promptedChat: object = {
      version: 1,
      type: "chat",
      id: "prompt",
      prompt: "Inspect the project",
      syncTimestamp: 5,
      cwd: "C:\\workspace",
      workFolders: [],
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const promptedExpected: object = {
      type: "chat",
      id: "prompt",
      prompt: "Inspect the project",
      syncTimestamp: 5,
      cwd: "C:\\workspace",
      workFolders: [],
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const workspaceValidation: unknown = (await validateWorkspaceRequest(JSON.stringify(promptedChat)))._unsafeUnwrap();
    assert.deepStrictEqual(workspaceValidation, promptedExpected);
    const invalidPromptPing: object = {
      version: 1,
      type: "ping",
      id: "ping",
      prompt: "not allowed"
    };
    const missingCwdRequest: object = {
      version: 1,
      type: "chat",
      id: "missing-cwd",
      prompt: "Inspect",
      workFolders: [],
      syncTimestamp: 5,
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const missingWorkFoldersRequest: object = {
      version: 1,
      type: "chat",
      id: "missing-work-folders",
      prompt: "Inspect",
      cwd: "C:\\workspace",
      syncTimestamp: 5,
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const missingPromptRequest: object = {
      version: 1,
      type: "chat",
      id: "missing-prompt",
      cwd: "C:\\workspace",
      workFolders: [],
      syncTimestamp: 5,
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const emptyWorkFolderRequest: object = {
      version: 1,
      type: "chat",
      id: "empty-work-folder",
      prompt: "Inspect",
      cwd: "C:\\workspace",
      workFolders: [""],
      syncTimestamp: 5,
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const emptyCwdRequest: object = {
      version: 1,
      type: "chat",
      id: "empty-cwd",
      prompt: "Inspect",
      cwd: "",
      workFolders: [],
      syncTimestamp: 5,
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const workspaceValidationError: unknown = (await validateWorkspaceRequest(JSON.stringify(invalidPromptPing)))._unsafeUnwrapErr();
    assert.strictEqual(workspaceValidationError, "Invalid request");
    const extraFieldRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify({ version: 1, type: "chat", id: "one", extra: true })))._unsafeUnwrapErr();
    assert.strictEqual(extraFieldRequestError, "Invalid request");
    const missingCwdRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(missingCwdRequest)))._unsafeUnwrapErr();
    assert.strictEqual(missingCwdRequestError, "Invalid cwd");
    const missingWorkFoldersRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(missingWorkFoldersRequest)))._unsafeUnwrapErr();
    assert.strictEqual(missingWorkFoldersRequestError, "Invalid work folders");
    const missingPromptRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(missingPromptRequest)))._unsafeUnwrapErr();
    assert.strictEqual(missingPromptRequestError, "Invalid prompt");
    const emptyWorkFolderRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(emptyWorkFolderRequest)))._unsafeUnwrapErr();
    assert.strictEqual(emptyWorkFolderRequestError, "Invalid work folders");
    const negativeTimestampChat: object = {
      version: 1,
      type: "chat",
      id: "one",
      syncTimestamp: -1,
      prompt: "Inspect",
      cwd: "C:\\workspace",
      workFolders: [],
      projectName: "bridge-project",
      relatedFile: "",
      relatedClass: "",
      relatedMember: ""
    };
    const negativeTimestampRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(negativeTimestampChat)))._unsafeUnwrapErr();
    assert.strictEqual(negativeTimestampRequestError, "Invalid sync timestamp");
    const emptyCwdRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(emptyCwdRequest)))._unsafeUnwrapErr();
    assert.strictEqual(emptyCwdRequestError, "Invalid cwd");
    const scanRequest: object = {
      version: 1,
      type: "scan/tests",
      id: "scan",
      projectName: "bridge-project",
      workFolders: ["C:\\workspace"]
    };
    const scanExpected: object = {
      type: "scan/tests",
      id: "scan",
      projectName: "bridge-project",
      workFolders: ["C:\\workspace"],
      scanType: "tests"
    };
    const validatedScanRequest: unknown = (await validateWorkspaceRequest(JSON.stringify(scanRequest)))._unsafeUnwrap();
    assert.deepStrictEqual(validatedScanRequest, scanExpected);
    const codeRequest: object = {
      version: 1,
      type: "code/get",
      id: "code",
      projectName: "mock-project",
      workFolders: ["C:\\workspace"],
      filepath: "src/model.ts",
      typeName: "Widget"
    };
    const codeExpected: object = {
      type: "code/get",
      id: "code",
      projectName: "mock-project",
      workFolders: ["C:\\workspace"],
      filepath: "src/model.ts",
      typeName: "Widget"
    };
    const validatedCodeRequest: unknown = (await validateWorkspaceRequest(JSON.stringify(codeRequest)))._unsafeUnwrap();
    assert.deepStrictEqual(validatedCodeRequest, codeExpected);
    const missingProjectFoldersRequest: object = {
      version: 1,
      type: "workspace_folders",
      id: "missing-project"
    };
    const missingProjectFoldersRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(missingProjectFoldersRequest)))._unsafeUnwrapErr();
    assert.strictEqual(missingProjectFoldersRequestError, "Invalid project name");
    const missingProjectScanRequest: object = {
      version: 1,
      type: "scan/classes",
      id: "missing-project-scan",
      workFolders: ["C:\\workspace"]
    };
    const missingProjectScanRequestError: unknown = (await validateWorkspaceRequest(JSON.stringify(missingProjectScanRequest)))._unsafeUnwrapErr();
    assert.strictEqual(missingProjectScanRequestError, "Invalid project name");
  });
}
