import * as http from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { isChatPromptRequest, PendingEditorWaits, scheduleEditorWaitTimeout, validateWorkspaceRequest } from "@codaigram/bridge-protocol";
import type { WorkspaceSyncRequest } from "@codaigram/bridge-protocol";
import { logAndThrow } from "./config";
import type { CodeResponsePair, MockConfig, PromptResponsePair, TestFlowResponsePair } from "./config";
import { workspaceFoldersForScannedPaths } from "./workspaceFolders";
import { WebSocket, WebSocketServer } from "ws";
import type { RawData } from "ws";
import type { Duplex } from "node:stream";
import type { AddressInfo } from "node:net";

const HOST: string = "127.0.0.1";
const DEFAULT_ORIGINS: readonly string[] = ["https://codai.example"];

export async function startMock(config: MockConfig): Promise<http.Server> {
  return new MockBridgeServer(config).start();
}

class MockBridgeServer {
  readonly #config: MockConfig;
  readonly #httpServer: http.Server;
  readonly #webSocketServer: WebSocketServer;
  readonly #sessionIdByClient: Map<WebSocket, string> = new Map<WebSocket, string>();
  readonly #sessionStates: Map<string, "active" | "available"> = new Map<string, "active" | "available">();
  readonly #sessionClientById: Map<string, WebSocket> = new Map<string, WebSocket>();
  readonly #messageQueues: Map<WebSocket, Promise<void>> = new Map<WebSocket, Promise<void>>();
  readonly #completedUpgrades: WeakSet<Duplex> = new WeakSet<Duplex>();
  #pairingTokenState: "available" | "consumed" = "available";

  constructor(config: MockConfig) {
    this.#config = config;
    this.#httpServer = http.createServer(handleHttpRequest);
    this.#webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 65_536 });
    this.#httpServer.on("upgrade", this.onUpgrade.bind(this));
    this.#webSocketServer.on("connection", this.onConnection.bind(this));
  }

  async start(): Promise<http.Server> {
    const listening: Promise<unknown[]> = once(this.#httpServer, "listening");
    // UNTRUST-ALLOW-NULLISH: A missing configured port is the supported request for an ephemeral test-server port; this fallback lets the operating system choose an available port safely.
    this.#httpServer.listen(this.#config.port === undefined ? 0 : this.#config.port, HOST);
    await listening;
    const address: AddressInfo = listeningAddress(this.#httpServer);
    process.stdout.write(`CodAIgram Bridge mock listening on ws://${HOST}:${address.port}\n`);
    return this.#httpServer;
  }

  private onUpgrade(request: http.IncomingMessage, socket: Duplex, head: Buffer): void {
    // UNTRUST-ALLOW-NULLISH: Node reports no address before binding and a string for pipe listeners; this server requires a TCP address, so preserve both API sentinel cases until rejecting them here.
    const address: string | AddressInfo | null = this.#httpServer.address();
    // UNTRUST-ALLOW-NULLISH: The listener can lack a TCP address before binding; preserve that state so host validation rejects upgrades until the port exists.
    const expectedPort: number | undefined = address && typeof address !== "string" ? address.port : undefined;
    const hostHeader: string = request.headers.host ?? "";
    const expectedHost: boolean = typeof expectedPort === "number" && (hostHeader === `localhost:${expectedPort}` || hostHeader === `${HOST}:${expectedPort}`);
    const originHeader: string = request.headers.origin ?? "";
    const trustedOrigins: readonly string[] = this.#config.trustedOrigins ?? DEFAULT_ORIGINS;
    const acceptedOrigin: boolean = originHeader.length > 0 && trustedOrigins.includes(originHeader);
    const requestText: string = request.url ?? "/";
    const validUrl: boolean = URL.canParse(requestText, `ws://${HOST}`);
    // UNTRUST-ALLOW-NULLISH: A malformed request URL cannot produce a URL instance; represent that parse failure as absent so route validation rejects it before any URL property is read.
    const requestUrl: URL | undefined = validUrl ? new URL(requestText, `ws://${HOST}`) : undefined;
    // UNTRUST-ALLOW-NULLISH: A malformed URL has no pathname; optional access safely makes every route comparison fail before the request is accepted.
    const isPairingRoute: boolean = requestUrl?.pathname === `/${this.#config.authtoken}` && this.#pairingTokenState === "available";
    // UNTRUST-ALLOW-NULLISH: A malformed URL has no session path; treating that as an empty id makes the route fail closed without fabricating a session.
    const suppliedSessionId: string = requestUrl?.pathname.startsWith("/session/") ? requestUrl.pathname.slice("/session/".length) : "";
    const previousSessionClient: WebSocket | undefined = this.#sessionClientById.get(suppliedSessionId);
    // UNTRUST-ALLOW-NULLISH: Session identifiers may have no registered client yet; only a present client can be classified as disconnected and reclaimed.
    const previousSessionIsClosed: boolean = previousSessionClient !== undefined && previousSessionClient.readyState !== WebSocket.OPEN;
    const isSessionRoute: boolean = suppliedSessionId.length > 0 && (this.#sessionStates.get(suppliedSessionId) === "available" || previousSessionIsClosed);
    if (!expectedHost || !acceptedOrigin || !requestUrl || (!isPairingRoute && !isSessionRoute)) {
      rejectUpgrade(socket);
      return;
    }
    const sessionId: string = isSessionRoute ? suppliedSessionId : randomBytes(32).toString("base64url");
    this.#sessionStates.set(sessionId, "active");
    if (previousSessionIsClosed) this.#sessionClientById.delete(sessionId);
    socket.once("close", this.onUpgradeSocketClose.bind(this, socket, sessionId));
    this.#webSocketServer.handleUpgrade(request, socket, head, this.onUpgradeComplete.bind(this, socket, sessionId, isPairingRoute));
  }

  private onUpgradeSocketClose(socket: Duplex, sessionId: string): void {
    if (!this.#completedUpgrades.has(socket)) this.#sessionStates.set(sessionId, "available");
  }

  private onUpgradeComplete(socket: Duplex, sessionId: string, isPairingRoute: boolean, client: WebSocket): void {
    this.#completedUpgrades.add(socket);
    if (isPairingRoute) this.#pairingTokenState = "consumed";
    this.#sessionIdByClient.set(client, sessionId);
    this.#sessionClientById.set(sessionId, client);
    this.#webSocketServer.emit("connection", client);
  }

  private onConnection(client: WebSocket): void {
    const waits: PendingEditorWaits = new PendingEditorWaits(this.onRequestTimeout.bind(this, client), scheduleEditorWaitTimeout);
    // UNTRUST-ALLOW-NULLISH: A connection may arrive without a paired session only during protocol recovery; keep the absent id explicit so close handling does not invent a session.
    const sessionId: string | undefined = this.#sessionIdByClient.get(client);
    client.once("close", this.onClientClose.bind(this, client, waits, sessionId));
    this.#messageQueues.set(client, Promise.resolve());
    client.on("message", this.onClientMessage.bind(this, client, waits));
    sendJson(client, { version: 1, type: "welcome" });
    if (sessionId) sendJson(client, { version: 1, type: "session", sessionId });
  }

  private onRequestTimeout(client: WebSocket, id: string): void {
    if (client.readyState === WebSocket.OPEN) sendError(client, id, "request_timeout");
  }

  private onClientClose(client: WebSocket, waits: PendingEditorWaits, sessionId: string | undefined): void {
    waits.clear();
    if (sessionId) this.#sessionStates.set(sessionId, "available");
    if (sessionId && this.#sessionClientById.get(sessionId) === client) this.#sessionClientById.delete(sessionId);
    this.#sessionIdByClient.delete(client);
    this.#messageQueues.delete(client);
  }

  private onClientMessage(client: WebSocket, waits: PendingEditorWaits, data: RawData, binary: boolean): void {
    if (binary) return;
    const previousQueue: Promise<void> = this.#messageQueues.get(client) ?? Promise.resolve();
    const nextQueue: Promise<void> = previousQueue.then((): Promise<void> => this.processRequest(client, waits, data.toString()));
    this.#messageQueues.set(client, nextQueue.then(ignoreAsyncFailure, ignoreAsyncFailure));
  }

  private async processRequest(client: WebSocket, waits: PendingEditorWaits, requestText: string): Promise<void> {
    const validation: Awaited<ReturnType<typeof validateWorkspaceRequest>> = await validateWorkspaceRequest(requestText);
    if (validation.isErr() || client.readyState !== WebSocket.OPEN) return;
    const request: WorkspaceSyncRequest = validation.value;
    if (waits.has(request.id)) {
      waits.clear();
      client.close(1008);
      return;
    }
    if (request.type === "ping") return sendJson(client, { version: 1, type: "pong", id: request.id });
    if (request.type === "workspace_folders") return this.sendWorkspaceFolders(client, request);
    if (request.type === "code/get") return this.sendCode(client, request);
    if (request.type === "test-flow/get") return this.sendTestFlow(client, request);
    if (isChatPromptRequest(request)) return this.sendChatResponse(client, request);
    if (request.type === "cancel") return this.cancelWait(client, waits, request.id, request.targetId);
    if (request.type === "wait_for_active_editor_change") return this.addEditorWait(client, waits, request.id);
    sendError(client, request.id, "unsupported_request");
  }

  private sendWorkspaceFolders(client: WebSocket, request: WorkspaceSyncRequest): void {
    if (request.type !== "workspace_folders") return;
    sendJson(client, {
      version: 1,
      type: "workspace_folders",
      id: request.id,
      projectName: request.projectName,
      syncTimestamp: this.#config.workspaceLastModified,
      folders: workspaceFoldersForScannedPaths(this.#config.workspaceFolders, request.scannedFolderPaths ?? [])
    });
  }

  private sendCode(client: WebSocket, request: WorkspaceSyncRequest): void {
    if (request.type !== "code/get") return;
    const match: CodeResponsePair | undefined = this.#config.codeResponses.find((item: CodeResponsePair): boolean => item.projectName === request.projectName && item.filepath === request.filepath && item.typeName === request.typeName);
    if (!match || JSON.stringify(match.expectedWorkFolders) !== JSON.stringify(request.workFolders)) return sendError(client, request.id, "code_not_found");
    sendJson(client, {
      version: 1,
      type: "code_response",
      id: request.id,
      projectName: request.projectName,
      code: match.code
    });
  }

  private sendTestFlow(client: WebSocket, request: WorkspaceSyncRequest): void {
    if (request.type !== "test-flow/get") return;
    const match: TestFlowResponsePair | undefined = this.#config.testFlowResponses.find((item: TestFlowResponsePair): boolean => item.projectName === request.projectName && item.workspaceFolder === request.workspaceFolder && item.filepath === request.filepath && item.group === request.group && item.testName === request.testName);
    if (!match || JSON.stringify(match.expectedWorkFolders) !== JSON.stringify(request.workFolders)) return sendError(client, request.id, "test_flow_not_found");
    // UNTRUST-ALLOW-NULLISH: A missing delay means send the fixture response synchronously; an explicit delay schedules the same response for timeout and ordering tests.
    if (match.delayMs) setTimeout(this.sendTestFlowResponse.bind(this, client, request, match), match.delayMs);
    else this.sendTestFlowResponse(client, request, match);
  }

  private sendTestFlowResponse(client: WebSocket, request: WorkspaceSyncRequest, match: TestFlowResponsePair): void {
    if (request.type !== "test-flow/get") return;
    sendJson(client, {
      version: 1,
      type: "test_flow_response",
      id: request.id,
      projectName: request.projectName,
      group: request.group,
      testName: request.testName,
      flow: match.flow
    });
  }

  private sendChatResponse(client: WebSocket, request: WorkspaceSyncRequest): void {
    if (!isChatPromptRequest(request)) return;
    if (request.syncTimestamp !== this.#config.workspaceLastModified) {
      sendJson(client, {
        version: 1,
        type: "error",
        id: request.id,
        code: "workspace_sync_required",
        syncTimestamp: this.#config.workspaceLastModified,
        required: ["workspace_folders"]
      });
      return;
    }
    const match: PromptResponsePair | undefined = this.#config.promptResponses.find((pair: PromptResponsePair): boolean => pair.prompt === request.prompt);
    if (!match) return sendJson(client, {
      version: 1,
      type: "error",
      id: request.id,
      code: "prompt_not_found",
      status: 500
    });
    const validOptions: boolean = match.expectedCwd === request.cwd && JSON.stringify(match.expectedWorkFolders) === JSON.stringify(request.workFolders);
    if (!validOptions) return sendError(client, request.id, "prompt_options_mismatch");
    sendSyntheticChatResponse(client, request.id, match.response);
  }

  private cancelWait(client: WebSocket, waits: PendingEditorWaits, id: string, targetId: string | undefined): void {
    if (!targetId) return sendError(client, id, "unsupported_request");
    if (!waits.delete(targetId)) return sendError(client, id, "request_not_pending");
    sendJson(client, { version: 1, type: "cancelled", id, targetId });
    sendError(client, targetId, "request_cancelled");
  }

  private addEditorWait(client: WebSocket, waits: PendingEditorWaits, id: string): void {
    if (waits.size >= 32) sendError(client, id, "too_many_pending_requests");
    else waits.add(id);
  }
}

function listeningAddress(server: http.Server): AddressInfo {
  // UNTRUST-ALLOW-NULLISH: Node's public address API includes null before binding and strings for pipe listeners; this helper intentionally narrows those cases to a TCP address after the server starts.
  const address: string | AddressInfo | null = server.address();
  if (!address || typeof address === "string") logAndThrow("Mock listener did not expose an address.");
  return address;
}

function handleHttpRequest(request: http.IncomingMessage, response: http.ServerResponse): void {
  if (request.method !== "GET") {
    response.writeHead(405);
    response.end("Method Not Allowed");
    return;
  }
  response.writeHead(404);
  response.end("Not Found");
}

function rejectUpgrade(socket: Duplex): void {
  socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  socket.destroy();
}

function sendJson(client: WebSocket, value: unknown): void {
  client.send(JSON.stringify(value));
}

function sendError(client: WebSocket, id: string, code: string): void {
  sendJson(client, { version: 1, type: "error", id, code });
}

function ignoreAsyncFailure(): void {}

function sendSyntheticChatResponse(client: WebSocket, requestId: string, response: string): void {
  const threadId: string = `mock-thread-${requestId}`;
  sendJson(client, {
    version: 1,
    type: "chat_event",
    id: requestId,
    event: "thread/status/changed",
    data: { threadId, status: { type: "active", activeFlags: [] } }
  });
  const responseCharacters: readonly string[] = Array.from(response);
  for (let index: number = 0; index < responseCharacters.length; index += 4) {
    const delta: string = responseCharacters.slice(index, index + 4).join("");
    sendJson(client, { version: 1, type: "chat_delta", id: requestId, delta });
  }
  sendJson(client, {
    version: 1,
    type: "chat_response",
    id: requestId,
    response
  });
}
