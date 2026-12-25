import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setVisualScannedFolders } from '../test-support.js';
export type TestFlowNodeT = TestFlowCall | TestFlowProperty;

export interface TestFlowParameter {
  readonly name: string;
  readonly type: string;
  readonly value: string | TestFlowNodeT;
}

export interface TestFlowCall {
  // UNTRUST-ALLOW-NULLISH: The persisted test-flow format uses JSON null when a call has no module; preserving that sentinel distinguishes absence from a named module and keeps fixture data compatible.
  readonly module: string | null;
  // UNTRUST-ALLOW-NULLISH: The persisted test-flow format uses JSON null when a call has no class or interface; preserving that sentinel distinguishes module calls from named type members.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: The persisted test-flow format uses JSON null when a function call has no receiver; preserving that sentinel distinguishes a free function from a call on an object.
  readonly object: string | TestFlowNodeT | null;
  // UNTRUST-ALLOW-BOOLEAN: The serialized test-flow schema uses this established boolean to mark calls with singleton receivers. A string enum would change stored flow files and require a translation layer without adding information beyond calltype.
  readonly singleton: boolean;
  readonly calltype: 'module' | 'object' | 'function';
  readonly call: string;
  readonly assignedTo?: string;
  readonly line: number;
  readonly parameters: readonly TestFlowParameter[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
}

export interface TestFlowProperty {
  // UNTRUST-ALLOW-NULLISH: Serialized property accesses do not belong to a module; JSON null preserves that schema state and distinguishes property flow nodes from module-level calls.
  readonly module: null;
  // UNTRUST-ALLOW-NULLISH: Serialized property accesses have no class or interface call target; JSON null preserves the schema state that identifies a property node.
  readonly classOrInterface: null;
  readonly object: string | TestFlowNodeT;
  readonly singleton: false;
  readonly calltype: 'prop';
  // UNTRUST-ALLOW-NULLISH: A property access has no invoked method name in the persisted flow schema; retaining JSON null distinguishes property nodes from call nodes.
  readonly call: null;
  readonly property: string;
  readonly line: number;
  readonly parameters: readonly [];
  readonly 'return-type': string;
}

export interface TestFlow {
  readonly testname: string;
  // UNTRUST-ALLOW-NULLISH: Some imported test-flow fixtures have no test category; the serialized JSON null preserves that omission without inventing a category.
  readonly testType: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | null;
  readonly calls: readonly TestFlowCall[];
}

export interface MockWorkspace {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
  readonly configuredAgents?: readonly string[];
  readonly subfolders?: readonly MockWorkspace[];
}

export interface MockPromptResponse {
  readonly prompt: string;
  readonly response: string;
  readonly expectedCwd: string;
  readonly expectedWorkFolders: readonly string[];
}

interface MockCodeResponse {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly filepath: string;
  readonly typeName: string;
  readonly code: string | readonly string[];
}

interface MockFlowCallOptions {
  readonly parameters?: readonly TestFlowParameter[];
  readonly recursiveCall?: readonly string[];
  readonly line?: number;
}

export interface MockTestFlowResponse {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly workspaceFolder: string;
  readonly filepath: string;
  readonly group: string;
  readonly testName: string;
  readonly flow: TestFlow;
  readonly delayMs?: number;
}

export interface RunningMockBridge {
  readonly process: ChildProcessWithoutNullStreams;
  readonly connectionUrl: string;
  readonly configPath: string;
  readonly port: number;
}

interface MockBridgeConfig {
  readonly authtoken: string;
  readonly port: number;
  readonly workspaceFolders: readonly MockWorkspace[];
  readonly workspaceLastModified: number;
  readonly promptResponses: readonly unknown[];
  readonly codeResponses: readonly MockCodeResponse[];
  readonly testFlowResponses: readonly MockTestFlowResponse[];
  readonly trustedOrigins: readonly string[];
}

const MOCK_TOKEN: string = 'visual-test-token';
const WORKSPACE_TIMESTAMP: number = 1_900_000_000_000;
const TRUSTED_TEST_ORIGIN: string = 'http://127.0.0.1:41731';
// UNTRUST-ALLOW-NULLISH: Synthetic free-function fixtures have no module attribution, so null is the correct unknown-module value required by their structured flow schema.
const mockFlowModule: string | null = null;
// UNTRUST-ALLOW-NULLISH: Synthetic free-function fixtures have no declaring type, so null is the correct unknown-type value required by their structured flow schema.
const mockFlowClass: string | null = null;
// UNTRUST-ALLOW-NULLISH: Synthetic free-function fixtures have no receiver object, so null represents the absent object value required by the flow schema.
const mockFlowObject: string | null = null;

export function mockFlowCall(
  call: string,
  nested: MockFlowCallOptions = {},
): TestFlowCall {
  // UNTRUST-ALLOW-NULLISH: Synthetic free-function fixtures have no module or declaring type, so protocol null values accurately represent metadata absent from their fabricated source calls.
  const metadata: Omit<TestFlowCall, 'recursiveCall'> = {
    module: mockFlowModule,
    classOrInterface: mockFlowClass,
    object: mockFlowObject,
    singleton: false,
    calltype: 'function',
    call,
    line: nested.line ?? 1,
    parameters: nested.parameters ?? [],
    'return-type': 'unknown',
  };
  if (nested.recursiveCall) return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    line: metadata.line,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
    recursiveCall: nested.recursiveCall,
  };
  return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    line: metadata.line,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
  };
}

export async function startMockBridgeWithFolders(
  folders: readonly MockWorkspace[],
  port: number = 0,
  promptResponses: readonly MockPromptResponse[] = [],
  codeResponses: readonly MockCodeResponse[] = [],
  testFlowResponses: readonly MockTestFlowResponse[] = [],
  scannedFolderPaths: readonly string[] = flattenMockWorkspacePaths(folders),
): Promise<RunningMockBridge> {
  await setVisualScannedFolders(scannedFolderPaths);
  const configPath: string = join(tmpdir(), `codaigram-bridge-mock-${process.pid}-${Date.now()}.json`);
  const config: MockBridgeConfig = {
    authtoken: MOCK_TOKEN,
    port,
    workspaceFolders: folders,
    workspaceLastModified: WORKSPACE_TIMESTAMP,
    promptResponses,
    codeResponses,
    testFlowResponses,
    trustedOrigins: [TRUSTED_TEST_ORIGIN],
  };
  writeFileSync(configPath, JSON.stringify(config), 'utf8');
  const childProcess: ChildProcessWithoutNullStreams = spawn(process.execPath, [resolve('bridge-mock/dist/main.js'), configPath], { cwd: process.cwd(), stdio: 'pipe' });
  const allocatedPort: number = await new MockBridgeStartup(childProcess).waitForPort();
  return {
    process: childProcess,
    connectionUrl: `http://127.0.0.1:${String(allocatedPort)}/${MOCK_TOKEN}`,
    configPath,
    port: allocatedPort,
  };
}

function flattenMockWorkspacePaths(folders: readonly MockWorkspace[]): readonly string[] {
  return folders.flatMap((folder: MockWorkspace): string | readonly string[] => [
    scannedPathFromWorkspaceUri(folder.uri),
    ...flattenMockWorkspacePaths(folder.subfolders ?? []),
  ]);
}

function scannedPathFromWorkspaceUri(uri: string): string {
  return decodeURIComponent(uri.replace(/^file:\/\//u, '').replace(/^\//u, ''));
}

interface ResolveMockPort {
  (port: number): void;
}
interface RejectMockPort {
  (error: Error): void;
}

class MockBridgeStartup {
  readonly #childProcess: ChildProcessWithoutNullStreams;
  #standardOutput: string = '';
  #standardError: string = '';
  #state: 'pending' | 'settled' = 'pending';
  #resolvePort!: ResolveMockPort;
  #rejectPort!: RejectMockPort;
  #startupTimeout!: ReturnType<typeof setTimeout>;

  constructor(childProcess: ChildProcessWithoutNullStreams) {
    this.#childProcess = childProcess;
  }

  waitForPort(): Promise<number> {
    return new Promise<number>((resolvePort: ResolveMockPort, rejectPort: RejectMockPort): void => {
      this.#resolvePort = resolvePort;
      this.#rejectPort = rejectPort;
      this.#attachListeners();
    });
  }

  #attachListeners(): void {
    this.#startupTimeout = setTimeout(this.#onTimeout.bind(this), 10_000);
    this.#childProcess.stdout.on('data', this.#onStandardOutput.bind(this));
    this.#childProcess.stderr.on('data', this.#onStandardError.bind(this));
    this.#childProcess.once('error', this.#onProcessError.bind(this));
    this.#childProcess.once('exit', this.#onProcessExit.bind(this));
  }

  #onTimeout(): void {
    if (this.#state === 'settled') return;
    this.#childProcess.kill();
    this.#fail(new Error('Timed out waiting for bridge-mock to start.'));
  }

  #onStandardOutput(chunk: Buffer): void {
    if (this.#state === 'settled') return;
    this.#standardOutput += chunk.toString();
    // UNTRUST-ALLOW-NULLISH: Startup output arrives in arbitrary chunks, so no port match is expected until the mock bridge logs its listening address.
    const match: RegExpExecArray | null = /listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(this.#standardOutput);
    if (!match || !match[1]) return;
    this.#state = 'settled';
    clearTimeout(this.#startupTimeout);
    this.#resolvePort(Number(match[1]));
  }

  #onStandardError(chunk: Buffer): void {
    this.#standardError += chunk.toString();
  }

  #onProcessError(error: Error): void {
    this.#fail(error);
  }

  #onProcessExit(): void {
    this.#fail(new Error(this.#standardError || 'bridge-mock exited before it started.'));
  }

  #fail(error: Error): void {
    if (this.#state === 'settled') return;
    this.#state = 'settled';
    clearTimeout(this.#startupTimeout);
    this.#rejectPort(error);
  }
}

export async function stopMockBridge(mockProcess: ChildProcessWithoutNullStreams): Promise<void> {
  // UNTRUST-ALLOW-NULLISH: Node reports null exit and signal codes while a child is still running; checking both avoids killing or awaiting an already stopped mock process.
  if (mockProcess.exitCode !== null || mockProcess.signalCode !== null) return;
  mockProcess.kill();
  await new Promise<void>((resolveStop) => mockProcess.once('exit', () => resolveStop()));
}

export async function removeMockBridgeConfig(configPath: string): Promise<void> {
  unlinkSync(configPath);
}
