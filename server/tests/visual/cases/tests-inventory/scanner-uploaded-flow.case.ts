import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, visualApiBaseUrl } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse, type RunningMockBridge } from '../../support/mock-bridge.js';

type VisualPageT = typeof page;
type PageRoleLocatorT = ReturnType<VisualPageT['getByRole']>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders flow metadata uploaded by the scanner through the server API',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Run the scanner on a temporary test case, upload its generated flow metadata through updateTests, reload the Tests client, and render the associated generated flow.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const CASE_NAME: string = 'generated';
const FLOW_PATH: string = 'cases/generated.case.flow.json';
interface MockBridgeProcessState {
  process?: ChildProcessWithoutNullStreams;
  configPath?: string;
}
async function runScanner(argumentsList: readonly string[]): Promise<void> {
  await new Promise<void>((resolve, reject): void => attachScannerProcess(argumentsList, resolve, reject));
}

interface ScannerProcessState {
  output: string;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
}

function attachScannerProcess(argumentsList: readonly string[], resolveProcess: () => void, rejectProcess: (error: Error) => void): void {
  const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [...argumentsList], { stdio: 'pipe' });
  const state: ScannerProcessState = {
    output: '',
    resolve: resolveProcess,
    reject: rejectProcess
  };
  child.stdout.on('data', (chunk: Buffer): void => appendScannerOutput(state, chunk));
  child.stderr.on('data', (chunk: Buffer): void => appendScannerOutput(state, chunk));
  child.once('error', (error: Error): void => state.reject(error));
  // UNTRUST-ALLOW-NULLISH: Node's child close event supplies null when the scanner exits by signal, and that value belongs in the failure diagnostic.
  child.once('close', (exitCode: number | null): void => finishScannerProcess(state, exitCode));
}

function appendScannerOutput(state: ScannerProcessState, chunk: Buffer): void {
  state.output += chunk.toString();
}

function finishScannerProcess(
  state: ScannerProcessState,
  // UNTRUST-ALLOW-NULLISH: Node's close event reports null when the scanner exits by signal; preserve this external API value so the test can report the true exit condition.
  exitCode: number | null,
): void {
  if (exitCode === 0) state.resolve();
  else state.reject(new Error(`Scanner exited with ${String(exitCode)}: ${state.output}`));
}

export function registerScannerUploadedFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const temporaryRoot: string = mkdtempSync(path.resolve('temptest_scanner-browser-'));
    const sourceRoot: string = path.join(temporaryRoot, 'src');
    const casesRoot: string = path.join(sourceRoot, 'cases');
    const casePath: string = path.join(casesRoot, `${CASE_NAME}.case.ts`);
    const flowPath: string = path.join(casesRoot, `${CASE_NAME}.case.flow.json`);
    const groupPath: string = path.join(sourceRoot, 'model.test.ts');
    const scannerLogPath: string = path.join(temporaryRoot, 'scanner.log');
    const workspaceName: string = path.basename(sourceRoot);
    mkdirSync(casesRoot, { recursive: true });
    writeFileSync(groupPath, 'export {};', 'utf8');
    writeFileSync(casePath, [
      'declare function test(name: string, callback: () => void): void;',
      "export const TEST_CASE_METADATA = { title: 'scanner-generated-flow', prompt: { availability: 'available', history: [] } };",
      'function loadClasses(): void { readClassDetails(); }',
      'function readClassDetails(): void {}',
      'test(TEST_CASE_METADATA.title, () => { loadClasses(); });',
    ].join(String.fromCharCode(10)), 'utf8');

    const mockBridgeCleanup: MockBridgeProcessState = {};
    try {
      await runScanner([
        path.resolve('scanner/dist/index.js'),
        PROJECT_NAME,
        sourceRoot,
        '--types',
        'test',
        '--server-url',
        visualApiBaseUrl(),
        '--logfile',
        scannerLogPath,
      ]);

      const generatedFlow: MockTestFlowResponse['flow'] = JSON.parse(readFileSync(flowPath, 'utf8')) as MockTestFlowResponse['flow'];
      assert.equal(generatedFlow.testname, 'scanner-generated-flow');
      const expectedWorkFolder: string = sourceRoot.replace(/\\/gu, '/');
      const response: MockTestFlowResponse = {
        projectName: PROJECT_NAME,
        expectedWorkFolders: [expectedWorkFolder],
        workspaceFolder: workspaceName,
        filepath: FLOW_PATH,
        group: 'model',
        testName: CASE_NAME,
        flow: generatedFlow,
      };
      const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
        name: workspaceName,
        uri: pathToFileURL(sourceRoot).href,
        index: 0,
      }], 0, [], [], [response]);
      mockBridgeCleanup.process = mockBridge.process;
      mockBridgeCleanup.configPath = mockBridge.configPath;

      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl, {
        aiSupportingFolderNames: [],
        workFolderNames: [workspaceName],
      });
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: new RegExp(CASE_NAME, 'u') }).click();

      const diagram: PageRoleLocatorT = page.getByRole('figure', { name: `Sequence diagram for model.${CASE_NAME}` });
      await diagram.waitFor({ state: 'visible' });
       const renderedParticipantNames: string[] = await diagram.locator('.test-sequence-participant').allTextContents();
       const expectedParticipantNames: string[] = ['Test', 'loadClasses'];
       assert.deepEqual(renderedParticipantNames, expectedParticipantNames);
       const renderedCallSequence: string[] = await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').allTextContents();
       const expectedCallSequence: string[] = [
        'Test calls loadClasses: loadClasses()',
        'loadClasses returns to Test: void',
      ];
       assert.deepEqual(renderedCallSequence, expectedCallSequence);
    } finally {
      if (mockBridgeCleanup.process) await stopMockBridge(mockBridgeCleanup.process);
      if (mockBridgeCleanup.configPath) await removeMockBridgeConfig(mockBridgeCleanup.configPath);
      rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });
}

