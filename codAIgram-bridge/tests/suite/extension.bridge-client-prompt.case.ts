import * as assert from "node:assert";
import * as path from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import type { RawData } from "ws";
import NodeWebSocket from "ws";
import { BridgeClient } from "@codaigram/bridge-protocol";
import type { BridgeSocket, GetCodeResultT, ScanClassResult, ScanTestsResult } from "@codaigram/bridge-protocol";
import type { BridgeApi } from "./extension.helpers";
import type { TestCaseMetadata } from "../testCaseMetadata";
import { getTypeCodes } from "@codaigram/scan-shared";
import type { AddressInfo } from "node:net";

// UNTRUST-ALLOW-NULLISH: WebSocketServer.address returns null before listening and a string for IPC; this fixture must confirm a real TCP address before opening a client connection.
type WebSocketServerAddressT = AddressInfo | string | null;

interface ChatRequest {
  readonly type: "chat/ask";
  readonly id: string;
  readonly cwd: string;
  readonly workFolders: readonly string[];
  readonly projectName: string;
  readonly relatedFile: string;
  readonly relatedClass: string;
  readonly relatedMember: string;
};

interface PromptRequestSnapshot {
  readonly cwd: string;
  readonly workFolders: readonly string[];
  readonly projectName: string;
  readonly relatedFile: string;
  readonly relatedClass: string;
  readonly relatedMember: string;
};
interface CodeRequest {
  readonly projectName?: string;
  readonly workFolders?: readonly string[];
  readonly filepath?: string;
  readonly typeName?: string;
};

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "sends a prompt and returns the AI response",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    reason: "The client prompt API is exercised against a deterministic protocol server.",
    history: [{ when: "2026/11/23 09:35", text: "Update bridge prompt-call tests to assert that cwd and workFolders are sent with each prompt." }]
  }
};

export function registerBridgeClientPromptCase(_getApi: () => BridgeApi, trustedOrigin: string): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: WebSocketServer = new WebSocketServer({ port: 0 });
    const promptRequests: PromptRequestSnapshot[] = [];
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const address: WebSocketServerAddressT = server.address();
    // UNTRUST-ALLOW-NULLISH: WebSocketServer.address() is null before listening and may be a string for IPC; this TCP fixture must reject both non-AddressInfo states.
    if (address === null || typeof address === "string") assert.fail("The prompt test server did not receive a TCP address.");
    function handlePromptConnection(socket: WebSocket): void {
      socket.send(JSON.stringify({ version: 1, type: "welcome" }));
      function handlePromptMessage(data: RawData): void {
        const request: { readonly type: string; readonly id: string } = JSON.parse(data.toString()) as { readonly type: string; readonly id: string };
        if (request.type === "workspace_folders") {
          socket.send(JSON.stringify({
            version: 1,
            type: "workspace_folders",
            id: request.id,
            projectName: "mock-project",
            syncTimestamp: 1,
            folders: []
          }));
        }
        if (request.type === "chat/ask") {
          const chatRequest: ChatRequest = request as ChatRequest;
          promptRequests.push({
            cwd: chatRequest.cwd,
            workFolders: chatRequest.workFolders,
            projectName: chatRequest.projectName,
            relatedFile: chatRequest.relatedFile,
            relatedClass: chatRequest.relatedClass,
            relatedMember: chatRequest.relatedMember
          });
          const response: string = JSON.stringify({
            version: 1,
            type: "chat_response",
            id: request.id,
            response: "Lincoln"
          });
          const responseDelayMs: number = promptRequests.length === 1 ? 1_100 : 0;
          setTimeout(() => socket.send(response), responseDelayMs);
        }
        if (request.type === "scan/tests") socket.send(JSON.stringify({
          version: 1,
          type: "scan_tests_response",
          id: request.id,
          projectName: "mock-project",
          result: { groups: ["model"], cases: [] }
        }));
        if (request.type === "scan/classes") socket.send(JSON.stringify({
          version: 1,
          type: "scan_classes_response",
          id: request.id,
          projectName: "mock-project",
          result: []
        }));
        if (request.type === "code/get") {
          const codeRequest: CodeRequest = request as CodeRequest;
          if (codeRequest.projectName !== "mock-project" && codeRequest.projectName !== "bbb") socket.send(JSON.stringify({
            version: 1,
            type: "error",
            id: request.id,
            code: "unknown_project"
          }));
                    else if (!codeRequest.workFolders || codeRequest.workFolders.length === 0) socket.send(JSON.stringify({
                      version: 1,
                      type: "error",
                      id: request.id,
                      code: "invalid_work_folders"
                    }));
                    else if (!codeRequest.filepath) socket.send(JSON.stringify({
                      version: 1,
                      type: "error",
                      id: request.id,
                      code: "invalid_filepath"
                    }));
                    else if (codeRequest.filepath.split(/[\\/]/u).includes("..")) socket.send(JSON.stringify({
                      version: 1,
                      type: "error",
                      id: request.id,
                      code: "invalid_filepath"
                    }));
          else {
            const codes: readonly string[] = getTypeCodes(codeRequest.workFolders, codeRequest.filepath, codeRequest.typeName ?? "", codeRequest.projectName ?? "");
            if (codes.length === 0) socket.send(JSON.stringify({
              version: 1,
              type: "error",
              id: request.id,
              code: "type_not_found"
            }));
                        else socket.send(JSON.stringify({
                          version: 1,
                          type: "code_response",
                          id: request.id,
                          code: codes.length === 1 ? codes[0] : codes
                        }));
          }
        }
      }
      socket.on("message", handlePromptMessage);
    }
    server.on("connection", handlePromptConnection);
    const client: BridgeClient = new BridgeClient(`ws://127.0.0.1:${address.port}/test-token`, trustedOrigin, (url, origin) => new NodeWebSocket(url, { headers: { Origin: origin } }) as unknown as BridgeSocket, 1_000, { chatTimeoutMs: 2_000 });
    try {
      await client.ready;
      const response: string = await client.promptAi("Who was the president of the US during the Civil War? Respond with only the family name.", {
        cwd: "C:\\workspace",
        workFolders: [],
        projectName: "mock-project",
        relatedFile: "src/president.ts",
        relatedClass: "President",
        relatedMember: "term"
      });
      assert.strictEqual(response, "Lincoln");
      const configuredResponse: string = await client.promptAi("Inspect both folders", {
        cwd: "C:\\workspace-main",
        workFolders: ["C:\\workspace-additional"],
        projectName: "mock-project",
        relatedFile: "",
        relatedClass: "",
        relatedMember: ""
      });
      assert.strictEqual(configuredResponse, "Lincoln");
      const testsScan: ScanTestsResult = await client.scanForTests("mock-project", ["C:\\workspace-main"]);
      const expectedGroups: unknown = ["model"];
      assert.deepStrictEqual(testsScan.groups, expectedGroups);
      const classesScan: readonly ScanClassResult[] = await client.scanForClasses("mock-project", ["C:\\workspace-main"]);
      const expectedClassesScanResult: unknown = [];
      assert.deepStrictEqual(classesScan, expectedClassesScanResult);
      const classCode: GetCodeResultT = await client.getCode("mock-project", [path.resolve(__dirname, "../../../../scanner/tests/test-fixtures/mock-testproject")], "src/classDetails/fixture---class-details.ts", "ClassDetails");
      const classCodeResultType: unknown = typeof classCode;
      assert.equal(classCodeResultType, "string");
      if (typeof classCode !== "string") assert.fail("ClassDetails lookup should return one source snippet.");
      const classCodePattern: RegExp = /class\s+ClassDetails|interface\s+ClassDetails/u;
      assert.match(classCode, classCodePattern);
      const projectNameRoots: readonly string[] = [
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-root"),
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-lower"),
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-title"),
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-mixed")
      ];
      const projectNameMatches: GetCodeResultT = await client.getCode("bbb", projectNameRoots, "cases/ccc.ts", "ProjectNamedType");
      if (!Array.isArray(projectNameMatches)) assert.fail("Project name lookup should return all matching snippets.");
      const projectNameMarkers: (string | undefined)[] = projectNameMatches.map((snippet: string): string | undefined => snippet.match(/marker:\s*"([^"]+)"/u)?.[1]);
      const sortedProjectNameMarkers: (string | undefined)[] = projectNameMarkers.sort();
      const expectedProjectNameMarkers: (string | undefined)[] = ["BbB", "Bbb", "bbb", "root"];
      assert.deepStrictEqual(sortedProjectNameMarkers, expectedProjectNameMarkers);
      const multiRoots: readonly string[] = [
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-one"),
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-two"),
        path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-three")
      ];
      const matchingCode: GetCodeResultT = await client.getCode("mock-project", multiRoots, "src/shared-type.ts", "SharedType");
      if (!Array.isArray(matchingCode)) assert.fail("Shared type lookup should return matching snippets from each workspace.");
      assert.strictEqual(matchingCode.length, 2);
      const everySnippetDeclaresSharedType: boolean = matchingCode.every((snippet: string): boolean => /class\s+SharedType/u.test(snippet));
      assert.ok(everySnippetDeclaresSharedType);
      const mockProjectRoot: string = path.resolve(__dirname, "../../../../scanner/tests/test-fixtures/mock-testproject");
      const unknownProjectRequest = (): Promise<unknown> => client.getCode("missing-project", [mockProjectRoot], "src/classDetails/fixture---class-details.ts", "ClassDetails");
      const unknownProjectError: RegExp = /unknown_project/u;
      await assert.rejects(unknownProjectRequest, unknownProjectError);
      const emptyWorkspaceListRequest = (): Promise<unknown> => client.getCode("mock-project", [], "src/classDetails/fixture---class-details.ts", "ClassDetails");
      const emptyWorkspaceListError: RegExp = /workFolders must be a non-empty list/u;
      await assert.rejects(emptyWorkspaceListRequest, emptyWorkspaceListError);
      const emptyFilepathRequest = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "", "ClassDetails");
      const emptyFilepathError: RegExp = /filepath must not be empty/u;
      await assert.rejects(emptyFilepathRequest, emptyFilepathError);
      const relativeTraversalRequest = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "../mock-testproject/src/classDetails/fixture---class-details.ts", "ClassDetails");
      const relativeTraversalError: RegExp = /relative traversal/u;
      await assert.rejects(relativeTraversalRequest, relativeTraversalError);
      const emptyProjectNameRequest = (): Promise<unknown> => client.getCode("", [mockProjectRoot], "src/classDetails/fixture---class-details.ts", "ClassDetails");
      const emptyProjectNameError: RegExp = /projectName must not be empty/u;
      await assert.rejects(emptyProjectNameRequest, emptyProjectNameError);
      const missingTypeNameRequest = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "src/classDetails/fixture---class-details.ts", "NoSuchType");
      const missingTypeNameError: RegExp = /type_not_found/u;
      await assert.rejects(missingTypeNameRequest, missingTypeNameError);
      const workspaceOutsideProjectRequest = (): Promise<unknown> => client.getCode("mock-project", [path.join(mockProjectRoot, "src")], "src/classDetails/fixture---class-details.ts", "ClassDetails");
      const workspaceOutsideProjectError: RegExp = /type_not_found/u;
      await assert.rejects(workspaceOutsideProjectRequest, workspaceOutsideProjectError);
      const expectedPromptRequestsResult: unknown = [
        {
          cwd: "C:\\workspace",
          workFolders: [],
          projectName: "mock-project",
          relatedFile: "src/president.ts",
          relatedClass: "President",
          relatedMember: "term"
        },
        {
          cwd: "C:\\workspace-main",
          workFolders: ["C:\\workspace-additional"],
          projectName: "mock-project",
          relatedFile: "",
          relatedClass: "",
          relatedMember: ""
        }
      ];
      assert.deepStrictEqual(promptRequests, expectedPromptRequestsResult);
      const invalidWorkingDirectoryRequest: Promise<string> = client.promptAi("Inspect", {
        cwd: "",
        workFolders: [],
        projectName: "mock-project",
        relatedFile: "",
        relatedClass: "",
        relatedMember: ""
      });
      const invalidWorkingDirectoryError: RegExp = /cwd must not be empty/u;
      await assert.rejects(invalidWorkingDirectoryRequest, invalidWorkingDirectoryError);
      const invalidWorkFoldersRequest: Promise<string> = client.promptAi("Inspect", {
        cwd: "C:\\workspace",
        workFolders: [""],
        projectName: "mock-project",
        relatedFile: "",
        relatedClass: "",
        relatedMember: ""
      });
      const invalidWorkFoldersError: RegExp = /workFolders must be a list of non-empty paths/u;
      await assert.rejects(invalidWorkFoldersRequest, invalidWorkFoldersError);
    } finally {
      await client.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
}


