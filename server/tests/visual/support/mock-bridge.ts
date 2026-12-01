import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export type TestFlowCallT = {
  // UNTRUST-ALLOW-NULLISH: This mock represents free-function calls without source-module attribution, so the flow contract must retain null as the explicit unknown-module value for these fixtures.
  readonly module: string | null;
  // UNTRUST-ALLOW-NULLISH: This mock represents free-function calls without a declaring type, so the flow contract must retain null as the explicit unknown-type value for these fixtures.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: Synthetic calls have no receiver object, so null records the absent object value required by their structured flow metadata.
  readonly object: string | null;
  // UNTRUST-ALLOW-BOOLEAN: The flow wire contract explicitly requires singleton to represent the two meaningful states true and false, so a boolean preserves this specified metadata field.
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly parameters: readonly { readonly name: string; readonly type: string }[];
  readonly 'return-type': string;
  readonly subcalls?: readonly TestFlowCallT[];
  readonly recursiveCall?: readonly string[];
};

export type TestFlowT = {
  readonly testname: string;
  readonly calls: readonly TestFlowCallT[];
};

export type MockWorkspaceT = {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
  readonly configuredAgents?: readonly string[];
  readonly subfolders?: readonly MockWorkspaceT[];
};

export type MockPromptResponseT = {
  readonly prompt: string;
  readonly response: string;
  readonly expectedCwd: string;
  readonly expectedWorkFolders: readonly string[];
};

export type MockCodeResponseT = {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly filepath: string;
  readonly typeName: string;
  readonly code: string | readonly string[];
};

export type MockTestFlowResponseT = {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly workspaceFolder: string;
  readonly filepath: string;
  readonly group: string;
  readonly testName: string;
  readonly flow: TestFlowT;
  readonly delayMs?: number;
};

export type RunningMockBridgeT = {
  readonly process: ChildProcessWithoutNullStreams;
  readonly connectionUrl: string;
  readonly configPath: string;
  readonly port: number;
};

type MockBridgeConfigT = {
  readonly authtoken: string;
  readonly port: number;
  readonly workspaceFolders: readonly MockWorkspaceT[];
  readonly workspaceLastModified: number;
  readonly promptResponses: readonly unknown[];
  readonly codeResponses: readonly MockCodeResponseT[];
  readonly testFlowResponses: readonly MockTestFlowResponseT[];
  readonly trustedOrigins: readonly string[];
};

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
  nested: Pick<TestFlowCallT, 'subcalls' | 'recursiveCall'> = {},
): TestFlowCallT {
  // UNTRUST-ALLOW-NULLISH: Synthetic free-function fixtures have no module or declaring type, so protocol null values accurately represent metadata absent from their fabricated source calls.
  const metadata: Omit<TestFlowCallT, 'subcalls' | 'recursiveCall'> = {
    module: mockFlowModule,
    classOrInterface: mockFlowClass,
    object: mockFlowObject,
    singleton: false,
    calltype: 'function',
    call,
    parameters: [],
    'return-type': 'unknown',
  };
  if (nested.subcalls) return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
    subcalls: nested.subcalls,
  };
  if (nested.recursiveCall) return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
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
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
  };
}

export async function startMockBridgeWithFolders(
  folders: readonly MockWorkspaceT[],
  port: number = 0,
  promptResponses: readonly MockPromptResponseT[] = [],
  codeResponses: readonly MockCodeResponseT[] = [],
  testFlowResponses: readonly MockTestFlowResponseT[] = [],
): Promise<RunningMockBridgeT> {
  const configPath: string = join(tmpdir(), `codaigram-bridge-mock-${process.pid}-${Date.now()}.json`);
  const config: MockBridgeConfigT = {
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
  let standardError: string = '';
  const allocatedPort: number = await new Promise<number>((resolvePort, rejectPort) => {
    let standardOutput: string = '';
    let settled: boolean = false;
    const startupTimeout: ReturnType<typeof setTimeout> = setTimeout(() => {
      if (settled) return;
      settled = true;
      childProcess.kill();
      rejectPort(new Error('Timed out waiting for bridge-mock to start.'));
    }, 10_000);
    childProcess.stdout.on('data', (chunk: Buffer) => {
      if (settled) return;
      standardOutput += chunk.toString();
      // UNTRUST-ALLOW-NULLISH: The bridge-mock readiness expression returns null until its listener line arrives, so the process startup wait must keep buffering output.
      const match: RegExpExecArray | null = /listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(standardOutput);
      if (!match || !match[1]) return;
      settled = true;
      clearTimeout(startupTimeout);
      resolvePort(Number(match[1]));
    });
    childProcess.stderr.on('data', (chunk: Buffer) => { standardError += chunk.toString(); });
    childProcess.once('error', (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimeout);
      rejectPort(error);
    });
    childProcess.once('exit', () => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimeout);
      rejectPort(new Error(standardError || 'bridge-mock exited before it started.'));
    });
  });
  return {
    process: childProcess,
    connectionUrl: `http://127.0.0.1:${String(allocatedPort)}/${MOCK_TOKEN}`,
    configPath,
    port: allocatedPort,
  };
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
