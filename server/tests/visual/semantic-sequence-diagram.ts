import type { Locator } from 'playwright';
import { connectToBridgeViaTestHook } from './semantic-chat.js';
import { assertLoadedPageHasNoScrollbars } from './semantic-page.js';
import { page, setVisualTests } from './test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse, type RunningMockBridge, type TestFlow } from './support/mock-bridge.js';

export type SequenceDiagramInspectionT = (diagram: Locator) => Promise<void>;

export const REGULAR_SEQUENCE_GEOMETRY_FLOW: TestFlow = {
  testname: 'sequence-arrow-geometry',
  testType: 'playwright',
  calls: [
    {
      module: 'mock:sequence',
      classOrInterface: 'SequenceWorker',
      object: 'worker',
      singleton: false,
      calltype: 'object',
      call: 'ping',
      line: 1,
      parameters: [{ name: 'payload', type: 'string', value: 'x' }],
      'return-type': 'string',
    },
    {
      module: 'mock:sequence',
      classOrInterface: 'SequenceWorker',
      object: 'worker',
      singleton: false,
      calltype: 'object',
      call: 'processARequestWithSeveralLongSegments',
      line: 2,
      parameters: [{
        name: 'payload',
        type: 'string',
        value: 'a long payload with several readable segments that must wrap naturally above its sequence arrow',
      }],
      'return-type': 'Promise<ReadonlyArray<WorkspaceFolder>>',
    },
    {
      module: 'mock:sequence',
      classOrInterface: 'SequenceWorker',
      object: 'worker',
      singleton: false,
      calltype: 'object',
      call: 'finish',
      line: 3,
      parameters: [{ name: 'result', type: 'string', value: 'done' }],
      'return-type': 'boolean',
    },
  ],
};

export const SELF_CALL_SEQUENCE_GEOMETRY_FLOW: TestFlow = {
  testname: 'sequence-self-call-label-geometry',
  testType: 'playwright',
  calls: [{
    module: 'mock:sequence',
    classOrInterface: 'SequenceWorker',
    object: 'worker',
    singleton: false,
    calltype: 'object',
    call: 'run',
    line: 1,
    parameters: [{
      name: 'result',
      type: 'string',
      value: {
        module: 'mock:sequence',
        classOrInterface: 'SequenceWorker',
        object: 'worker',
        singleton: false,
        calltype: 'object',
        call: 'nestedOperation',
        line: 2,
        parameters: [],
        'return-type': 'string',
      },
    }],
    'return-type': 'string',
  }],
};

export async function withSequenceDiagram(flow: TestFlow, inspect: SequenceDiagramInspectionT): Promise<void> {
  const projectName: string = 'mock-project';
  const workspacePath: string = 'C:/mock-project';
  const flowFile: string = `tests/${flow.testname}.case.flow.json`;
  const response: MockTestFlowResponse = {
    projectName,
    expectedWorkFolders: [workspacePath],
    workspaceFolder: projectName,
    filepath: flowFile,
    group: 'sequence-geometry',
    testName: flow.testname,
    flow,
  };
  const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
    name: projectName,
    uri: 'file:///C:/mock-project',
    index: 0,
  }], 0, [], [], [response]);
  try {
    await setVisualTests([{
      group: 'sequence-geometry',
      name: flow.testname,
      description: 'checks sequence diagram arrow and label geometry',
      prompt: 'Check sequence diagram label and arrow geometry.',
      sourceFile: { 
        workspaceFolder: projectName, 
        path: `tests/${flow.testname}.case.ts` },
      modifiedAt: '2026-12-03T00:00:00.000Z',
      flowFile: { workspaceFolder: projectName, path: flowFile },
    }]);
    await page.reload();
    await page.locator('.canvas').first().waitFor({ state: 'visible' });
    await connectToBridgeViaTestHook(mockBridge.connectionUrl);
    await page.getByRole('tab', { name: 'Tests' }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Tests');
    await page.getByRole('button', { name: new RegExp(flow.testname, 'u') }).click();
    const diagram: Locator = page.getByRole('figure', { 
      name: `Sequence diagram for sequence-geometry.${flow.testname}` });
    await diagram.waitFor({ state: 'visible' });
    await inspect(diagram);
  } finally {
    await stopMockBridge(mockBridge.process);
    await removeMockBridgeConfig(mockBridge.configPath);
  }
}
