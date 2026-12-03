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
        const address: ReturnType<WebSocketServer["address"]> = server.address();
                const assertionValue1: unknown = address && typeof address !== "string";
assert.ok(assertionValue1);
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
                        const assertionValue2: unknown = ["model"];
assert.deepStrictEqual(testsScan.groups, assertionValue2);
            const classesScan: readonly ScanClassResult[] = await client.scanForClasses("mock-project", ["C:\\workspace-main"]);
                        const assertionValue3: unknown = [];
assert.deepStrictEqual(classesScan, assertionValue3);
            const classCode: GetCodeResultT = await client.getCode("mock-project", [path.resolve(__dirname, "../../../../scanner/tests/test-fixtures/mock-testproject")], "src/class-details.ts", "ClassDetails");
                        const assertionValue4: unknown = typeof classCode;
assert.equal(assertionValue4, "string");
                        const assertionValue5: unknown = /class\s+ClassDetails|interface\s+ClassDetails/;
assert.match(classCode as string, assertionValue5);
            const projectNameRoots: readonly string[] = [
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-root"),
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-lower"),
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-title"),
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-mixed")
            ];
            const projectNameMatches: GetCodeResultT = await client.getCode("bbb", projectNameRoots, "cases/ccc.ts", "ProjectNamedType");
                        const assertionValue6: unknown = Array.isArray(projectNameMatches);
assert.ok(assertionValue6);
            assert.strictEqual(projectNameMatches.length, 4);
                        const assertionValue7: unknown = projectNameMatches.map((snippet: string): string | undefined => snippet.match(/marker:\s*"([^"]+)"/u)?.[1]).sort();
const assertionValue8: unknown = ["BbB", "Bbb", "bbb", "root"];
assert.deepStrictEqual(
              assertionValue7,
              assertionValue8
            );
            const multiRoots: readonly string[] = [
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-one"),
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-two"),
              path.resolve(__dirname, "../../../../codAIgram-bridge/tests/mock-get-code-project-three")
            ];
            const matchingCode: GetCodeResultT = await client.getCode("mock-project", multiRoots, "src/shared-type.ts", "SharedType");
                        const assertionValue9: unknown = Array.isArray(matchingCode);
assert.ok(assertionValue9);
            assert.strictEqual(matchingCode.length, 2);
                        const assertionValue10: unknown = matchingCode.every((snippet: string): boolean => /class\s+SharedType/u.test(snippet));
assert.ok(assertionValue10);
            const mockProjectRoot: string = path.resolve(__dirname, "../../../../scanner/tests/test-fixtures/mock-testproject");
            const assertionValue11 = (): Promise<unknown> => client.getCode("missing-project", [mockProjectRoot], "src/class-details.ts", "ClassDetails");
const assertionValue12: unknown = /unknown_project/;
await assert.rejects(assertionValue11, assertionValue12);
            const assertionValue13 = (): Promise<unknown> => client.getCode("mock-project", [], "src/class-details.ts", "ClassDetails");
const assertionValue14: unknown = /workFolders must be a non-empty list/;
await assert.rejects(assertionValue13, assertionValue14);
            const assertionValue15 = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "", "ClassDetails");
const assertionValue16: unknown = /filepath must not be empty/;
await assert.rejects(assertionValue15, assertionValue16);
            const assertionValue17 = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "../mock-testproject/src/class-details.ts", "ClassDetails");
const assertionValue18: unknown = /relative traversal/;
await assert.rejects(assertionValue17, assertionValue18);
            const assertionValue19 = (): Promise<unknown> => client.getCode("", [mockProjectRoot], "src/class-details.ts", "ClassDetails");
const assertionValue20: unknown = /projectName must not be empty/;
await assert.rejects(assertionValue19, assertionValue20);
            const assertionValue21 = (): Promise<unknown> => client.getCode("mock-project", [mockProjectRoot], "src/class-details.ts", "NoSuchType");
const assertionValue22: unknown = /type_not_found/;
await assert.rejects(assertionValue21, assertionValue22);
            const assertionValue23 = (): Promise<unknown> => client.getCode("mock-project", [path.join(mockProjectRoot, "src")], "src/class-details.ts", "ClassDetails");
const assertionValue24: unknown = /type_not_found/;
await assert.rejects(assertionValue23, assertionValue24);
                        const assertionValue25: unknown = [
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
assert.deepStrictEqual(promptRequests, assertionValue25);
                        const assertionValue26: unknown = client.promptAi("Inspect", {
                          cwd: "",
                          workFolders: [],
                          projectName: "mock-project",
                          relatedFile: "",
                          relatedClass: "",
                          relatedMember: ""
            });
const assertionValue27: unknown = /cwd must not be empty/;
await assert.rejects(assertionValue26, assertionValue27);
                        const assertionValue28: unknown = client.promptAi("Inspect", {
                          cwd: "C:\\workspace",
                          workFolders: [""],
                          projectName: "mock-project",
                          relatedFile: "",
                          relatedClass: "",
                          relatedMember: ""
            });
const assertionValue29: unknown = /workFolders must be a list of non-empty paths/;
await assert.rejects(assertionValue28, assertionValue29);
        } finally {
            await client.close();
            await new Promise<void>((resolve) => server.close(() => resolve()));
        }
    });
}


