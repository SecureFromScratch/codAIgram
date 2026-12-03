import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface TestFlowCall {
  // UNTRUST-ALLOW-NULLISH: This mock represents free-function calls without source-module attribution, so the flow contract must retain null as the explicit unknown-module value for these fixtures.
  readonly module: string | null;
  // UNTRUST-ALLOW-NULLISH: This mock represents free-function calls without a declaring type, so the flow contract must retain null as the explicit unknown-type value for these fixtures.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: Synthetic calls have no receiver object, so null records the absent object value required by their structured flow metadata.
  readonly object: string | null | TestFlowCall;
  // UNTRUST-ALLOW-BOOLEAN: The flow wire contract explicitly requires singleton to represent the two meaningful states true and false, so a boolean preserves this specified metadata field.
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly line: number;
  readonly parameters: readonly TestFlowParameter[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
}

interface TestFlowParameter {
  readonly name: string;
  readonly type: string;
  // UNTRUST-ALLOW-NULLISH: Generated flow fixtures preserve literal null values from test inputs and use nested calls in this same tagged value field.
  readonly value: string | number | boolean | null | TestFlowCall | readonly TestFlowCall[];
}

export interface TestFlow {
  readonly testname: string;
  // UNTRUST-ALLOW-NULLISH: The test-flow schema always carries this field; null explicitly means the scanner found no metadata category, and these fixtures exercise that wire-contract case.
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
  readonly parameters?: TestFlowCall['parameters'];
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
): Promise<RunningMockBridge> {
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
