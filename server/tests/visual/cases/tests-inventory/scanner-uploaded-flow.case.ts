import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, visualApiBaseUrl } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponseT, type RunningMockBridgeT } from '../../support/mock-bridge.js';

type VisualPageT = typeof page;
type PageRoleLocatorT = ReturnType<VisualPageT['getByRole']>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders flow metadata uploaded by the scanner through the server API',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Run the scanner on a temporary test case, upload its generated flow metadata through updateTests, reload the Tests client, and render the associated generated flow.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const CASE_NAME: string = 'generated';
const FLOW_PATH: string = 'cases/generated.case.flow.json';
async function runScanner(argumentsList: readonly string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [...argumentsList], { stdio: 'pipe' });
    let output: string = '';
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.once('error', reject);
    // UNTRUST-ALLOW-NULLISH: Node's child close event supplies null when the scanner exits by signal, and that value belongs in the failure diagnostic.
    child.once('close', (exitCode: number | null) => {
      if (exitCode === 0) resolve();
      else reject(new Error(`Scanner exited with ${String(exitCode)}: ${output}`));
    });
  });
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

    let mockBridgeProcess: ChildProcessWithoutNullStreams | undefined;
    let mockBridgeConfig: string | undefined;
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

      const generatedFlow: MockTestFlowResponseT['flow'] = JSON.parse(readFileSync(flowPath, 'utf8')) as MockTestFlowResponseT['flow'];
      assert.equal(generatedFlow.testname, 'scanner-generated-flow');
      const expectedWorkFolder: string = sourceRoot.replace(/\\/gu, '/');
      const response: MockTestFlowResponseT = {
        projectName: PROJECT_NAME,
        expectedWorkFolders: [expectedWorkFolder],
        workspaceFolder: workspaceName,
        filepath: FLOW_PATH,
        group: 'model',
        testName: CASE_NAME,
        flow: generatedFlow,
      };
      const mockBridge: RunningMockBridgeT = await startMockBridgeWithFolders([{
        name: workspaceName,
        uri: pathToFileURL(sourceRoot).href,
        index: 0,
      }], 0, [], [], [response]);
      mockBridgeProcess = mockBridge.process;
      mockBridgeConfig = mockBridge.configPath;

      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl, {
        aiSupportingFolderNames: [],
        workFolderNames: [workspaceName],
      });
      await page.getByRole('tab', { name: 'Tests' }).click();
      await page.getByRole('button', { name: new RegExp(CASE_NAME, 'u') }).click();

      const diagram: PageRoleLocatorT = page.getByRole('figure', { name: `Sequence diagram for model.${CASE_NAME}` });
      await diagram.waitFor({ state: 'visible' });
      assert.deepEqual(await diagram.locator('.test-sequence-participant').allTextContents(), ['Test', 'loadClasses', 'readClassDetails']);
      assert.deepEqual(await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').allTextContents(), [
        'Test calls loadClasses: loadClasses',
        'loadClasses calls readClassDetails: readClassDetails',
        'readClassDetails returns to loadClasses: void',
        'loadClasses returns to Test: void',
      ]);
    } finally {
      if (mockBridgeProcess) await stopMockBridge(mockBridgeProcess);
      if (mockBridgeConfig) await removeMockBridgeConfig(mockBridgeConfig);
      rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });
}
