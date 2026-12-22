import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import { existsSync } from "node:fs";
import * as http from "node:http";
import type { Duplex } from "node:stream";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import * as vscode from "vscode";
import NodeWebSocket from "ws";
import type { MessageEvent as WebSocketMessageEvent } from "ws";
import type { RawData } from "ws";
import type { WorkspaceFolderInfo } from "@codaigram/bridge-protocol";

export const websocketTimeoutMs: number = 2_000;
export const fixedPort: number = 11100;
export const trustedOrigin: string = "https://codai.example";

export interface HttpResult {
    readonly body: string;
    readonly headers: http.IncomingHttpHeaders;
    readonly statusCode: number | undefined;
}

export interface ConnectedWebSocket {
    readonly socket: NodeWebSocket;
    readonly firstMessage: Promise<string>;
}

export interface BridgeApi {
    readonly port: number;
    readonly token: string;
    readonly getWorkspaceFolders: (projectName: string, scannedFolderPaths?: readonly string[]) => readonly WorkspaceFolderInfo[];
}

export function request(port: number, method: string): Promise<HttpResult> {
    return new Promise<HttpResult>(createHttpRequest.bind(port, port, method));
}

function createHttpRequest(port: number, method: string, resolve: (value: HttpResult | PromiseLike<HttpResult>) => void, reject: (reason?: unknown) => void): void {
    const httpRequest: http.ClientRequest = http.request(`http://127.0.0.1:${port}`, { method }, receiveHttpResponse.bind(resolve, resolve));
    httpRequest.once("error", reject);
    httpRequest.end();
}

function receiveHttpResponse(resolve: (value: HttpResult | PromiseLike<HttpResult>) => void, response: http.IncomingMessage): void {
    const chunks: Buffer[] = [];
    response.on("data", (chunk: Buffer) => chunks.push(chunk));
    response.on("end", () => resolve({
      body: Buffer.concat(chunks).toString("utf8"),
      headers: response.headers,
      statusCode: response.statusCode
    }));
}

export function rejectUpgrade(port: number, requestPath: string, hostHeader = `127.0.0.1:${port}`, origin?: string): Promise<number> {
    return new Promise<number>(rejectUpgradeRequest.bind(port, port, requestPath, hostHeader, origin));
}

function rejectUpgradeRequest(port: number, requestPath: string, hostHeader: string, origin: string | undefined, resolve: (value: number | PromiseLike<number>) => void, reject: (reason?: unknown) => void): void {
    const headers: http.OutgoingHttpHeaders = {
      Connection: "Upgrade",
      Upgrade: "websocket",
      "Sec-WebSocket-Key": Buffer.alloc(16).toString("base64"),
      "Sec-WebSocket-Version": "13"
    };
    if (hostHeader.length > 0) headers.Host = hostHeader;
    if (typeof origin === "string") headers.Origin = origin;
    const request: http.ClientRequest = http.request({
      host: "127.0.0.1",
      port,
      path: requestPath,
      setHost: hostHeader.length > 0,
      headers
    });
    request.once("upgrade", (_response, socket) => rejectUnexpectedUpgrade(socket, requestPath, reject));
    request.once("response", (response) => receiveRejectedUpgradeResponse(response, resolve));
    request.once("error", reject);
    request.end();
}

function rejectUnexpectedUpgrade(socket: Duplex, requestPath: string, reject: (reason?: unknown) => void): void {
    socket.destroy();
    reject(new Error(`Expected WebSocket upgrade ${requestPath} to be rejected.`));
}

function receiveRejectedUpgradeResponse(response: http.IncomingMessage, resolve: (value: number | PromiseLike<number>) => void): void {
    response.resume();
    response.once("end", () => resolve(response.statusCode ?? 0));
}

export function upgradeStatus(port: number, requestPath: string, hostHeader: string, origin?: string): Promise<number> {
    return new Promise<number>(upgradeRequestStatus.bind(port, port, requestPath, hostHeader, origin));
}

function upgradeRequestStatus(port: number, requestPath: string, hostHeader: string, origin: string | undefined, resolve: (value: number | PromiseLike<number>) => void, reject: (reason?: unknown) => void): void {
    const headers: http.OutgoingHttpHeaders = {
      Connection: "Upgrade",
      Host: hostHeader,
      Upgrade: "websocket",
      "Sec-WebSocket-Key": Buffer.alloc(16).toString("base64"),
      "Sec-WebSocket-Version": "13"
    };
    if (typeof origin === "string") headers.Origin = origin;
    const request: http.ClientRequest = http.request({ host: "127.0.0.1", port, path: requestPath, headers });
    request.once("upgrade", (_response, socket) => resolveUpgrade(socket, resolve));
    request.once("response", (response) => receiveRejectedUpgradeResponse(response, resolve));
    request.once("error", reject);
    request.end();
}

function resolveUpgrade(socket: Duplex, resolve: (value: number | PromiseLike<number>) => void): void {
    socket.destroy();
    resolve(101);
}

export function connectWebSocket(port: number, token: string, origin = trustedOrigin): Promise<ConnectedWebSocket> {
    return new Promise<ConnectedWebSocket>(openWebSocket.bind(port, port, token, origin));
}

function openWebSocket(port: number, token: string, origin: string, resolve: (value: ConnectedWebSocket | PromiseLike<ConnectedWebSocket>) => void, reject: (reason?: unknown) => void): void {
    const socket: NodeWebSocket = new NodeWebSocket(`ws://127.0.0.1:${port}/${token}`, { headers: { Origin: origin } });
    const timeout: NodeJS.Timeout = setTimeout(() => rejectWebSocketOpenTimeout(socket, reject), websocketTimeoutMs);
    const firstMessage: Promise<string> = new Promise<string>((messageResolve, messageReject) => attachFirstMessageListeners(socket, messageResolve, messageReject));
    socket.addEventListener("open", () => resolveOpenedWebSocket(socket, timeout, firstMessage, resolve), { once: true });
    socket.addEventListener("error", () => rejectWebSocketHandshake(timeout, reject), { once: true });
}

function attachFirstMessageListeners(socket: NodeWebSocket, resolve: (value: string | PromiseLike<string>) => void, reject: (reason?: unknown) => void): void {
    socket.addEventListener("message", (event) => resolveFirstMessage(event, resolve, reject), { once: true });
    socket.addEventListener("error", () => reject(new Error("WebSocket message failed.")), { once: true });
}

function resolveFirstMessage(event: WebSocketMessageEvent, resolve: (value: string | PromiseLike<string>) => void, reject: (reason?: unknown) => void): void {
    if (typeof event.data !== "string") {
        reject(new Error("Expected the first WebSocket message to be text."));
        return;
    }
    resolve(event.data);
}

function rejectWebSocketOpenTimeout(socket: NodeWebSocket, reject: (reason?: unknown) => void): void {
    socket.close();
    reject(new Error("Timed out waiting for the WebSocket connection to open."));
}

function resolveOpenedWebSocket(socket: NodeWebSocket, timeout: NodeJS.Timeout, firstMessage: Promise<string>, resolve: (value: ConnectedWebSocket | PromiseLike<ConnectedWebSocket>) => void): void {
    clearTimeout(timeout);
    resolve({ socket, firstMessage });
}

function rejectWebSocketHandshake(timeout: NodeJS.Timeout, reject: (reason?: unknown) => void): void {
    clearTimeout(timeout);
    reject(new Error("WebSocket handshake failed."));
}

export function closeWebSocket(socket: NodeWebSocket): Promise<void> {
    if (socket.readyState === NodeWebSocket.CLOSED) {
        return Promise.resolve();
    }
    return new Promise<void>(closeWebSocketExecutor.bind(socket, socket));
}

export function receiveMessages(socket: NodeWebSocket, count: number, timeoutMs = websocketTimeoutMs): Promise<string[]> {
    return new SocketMessageWait(socket, count, timeoutMs).wait();
}

export function waitForSocketClose(socket: NodeWebSocket, timeoutMs: number, timeoutMessage: string): Promise<number> {
    return new Promise<number>(registerSocketCloseWait.bind(socket, socket, timeoutMs, timeoutMessage));
}

function registerSocketCloseWait(socket: NodeWebSocket, timeoutMs: number, timeoutMessage: string, resolve: (value: number | PromiseLike<number>) => void, reject: (reason?: unknown) => void): void {
    const timeout: NodeJS.Timeout = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    socket.once("close", (code: number) => resolveSocketClose(timeout, code, resolve));
    socket.once("error", reject);
}

function resolveSocketClose(timeout: NodeJS.Timeout, code: number, resolve: (value: number | PromiseLike<number>) => void): void {
    clearTimeout(timeout);
    resolve(code);
}

class SocketMessageWait {
    readonly #socket: NodeWebSocket;
    readonly #count: number;
    readonly #timeoutMs: number;
    readonly #messages: string[] = [];
    #resolve: (messages: string[]) => void = discardMessages;
    #reject: (reason?: unknown) => void = rejectSocketWait;
    #timeout: NodeJS.Timeout;
    readonly #onMessage: (data: RawData) => void;

    public constructor(socket: NodeWebSocket, count: number, timeoutMs: number) {
        this.#socket = socket;
        this.#count = count;
        this.#timeoutMs = timeoutMs;
        this.#onMessage = this.handleMessage.bind(this);
        this.#timeout = setTimeout(this.handleTimeout.bind(this), timeoutMs);
        clearTimeout(this.#timeout);
    }

    public wait(): Promise<string[]> {
        return new Promise<string[]>(this.begin.bind(this));
    }

    private begin(resolve: (value: string[] | PromiseLike<string[]>) => void, reject: (reason?: unknown) => void): void {
        this.#resolve = resolve;
        this.#reject = reject;
        this.#timeout = setTimeout(this.handleTimeout.bind(this), this.#timeoutMs);
        this.#socket.on("message", this.#onMessage);
    }

    private handleMessage(data: RawData): void {
        this.#messages.push(data.toString());
        if (this.#messages.length !== this.#count) return;
        this.finish();
        this.#resolve(this.#messages);
    }

    private handleTimeout(): void {
        this.finish();
        this.#reject(new Error("Timed out waiting for WebSocket responses."));
    }

    private finish(): void {
        clearTimeout(this.#timeout);
        this.#socket.removeListener("message", this.#onMessage);
    }
}

function discardMessages(_messages: string[]): void {}

function rejectSocketWait(_reason?: unknown): void {}

function closeWebSocketExecutor(socket: NodeWebSocket, resolve: (value: void | PromiseLike<void>) => void, reject: (reason?: unknown) => void): void {
    const timeout: NodeJS.Timeout = setTimeout(() => reject(new Error("Timed out waiting for WebSocket shutdown.")), websocketTimeoutMs);
    socket.addEventListener("close", () => resolveWebSocketClosed(timeout, resolve), { once: true });
    socket.close();
}

function resolveWebSocketClosed(timeout: NodeJS.Timeout, resolve: (value: void | PromiseLike<void>) => void): void {
    clearTimeout(timeout);
    resolve();
}

export async function waitForFile(filePath: string, timeoutMs: number): Promise<void> {
    const deadline: number = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (existsSync(filePath)) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // UNTRUST-ALLOW-UNLOGGED-THROW: The integration test framework reports this timeout after the test fails; reporting it here would duplicate that failure and expose fixture paths.
    throw new Error(`Timed out waiting for ${filePath}.`);
}


