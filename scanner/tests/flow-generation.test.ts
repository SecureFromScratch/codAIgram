import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

type FlowCallT = {
  readonly module: string | null;
  readonly classOrInterface: string | null;
  readonly object: string | null | FlowNodeT;
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function' | 'prop';
  readonly call: string | null;
  readonly assignedTo?: string;
  readonly property?: string;
  readonly line: number;
  readonly parameters: readonly { readonly name: string; readonly type: string; readonly value: string | FlowNodeT }[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
};

type FlowNodeT = FlowCallT;
interface TestFlow {
  readonly testname: string;
  readonly testType: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | null;
  readonly calls: readonly FlowCallT[];
}

function scan(rootPath: string, logPath: string): void {
  execFileSync(process.execPath, [
    path.resolve('dist/index.js'),
    'flow-fixture',
    rootPath,
    '--types',
    'test',
    '--logfile',
    logPath,
  ], { stdio: 'pipe' });
}

function allCalls(calls: readonly FlowCallT[]): readonly FlowCallT[] {
  const result: FlowCallT[] = [];
  function visit(node: FlowNodeT): void {
    if (node.calltype === 'prop') {
      if (typeof node.object === 'object' && node.object !== null) visit(node.object);
      return;
    }
    result.push(node);
    if (typeof node.object === 'object' && node.object !== null) visit(node.object);
    node.parameters.forEach((parameter) => {
      if (typeof parameter.value === 'object') visit(parameter.value);
    });
  }
  calls.forEach(visit);
  return result;
}

test('test scans store argument values and nested calls on their parameter entries', () => {
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-generation-'));
  const casesDirectory: string = path.join(temporaryDirectory, 'cases');
  const groupPath: string = path.join(temporaryDirectory, 'model.test.ts');
  const casePath: string = path.join(casesDirectory, 'sample.case.ts');
  const flowPath: string = path.join(casesDirectory, 'sample.case.flow.json');
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  mkdirSync(casesDirectory);
  writeFileSync(groupPath, 'export {};\n', 'utf8');
  writeFileSync(casePath, [
    "declare function it(name: string, callback: () => void): void;",
    "export const TEST_CASE_METADATA = { title: 'records call arguments and nested expressions', testType: 'internalApi', prompt: { availability: 'available', history: [] } };",
    'function parse(input: string): string { return input; }',
    'function rootCall(input: string, unused?: number): void { void input; }',
    "export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { const callResult: void = rootCall(parse('sample')); }); }",
  ].join('\n'), 'utf8');

  try {
    scan(temporaryDirectory, logPath);
    const firstFlow: TestFlow = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlow;
    assert.deepEqual(Object.keys(firstFlow), ['testname', 'testType', 'calls']);
    assert.equal(firstFlow.testname, 'records call arguments and nested expressions');
    assert.equal(firstFlow.testType, 'internalApi');
    assert.deepEqual(firstFlow.calls, [{
      module: null,
      classOrInterface: null,
      object: null,
      singleton: false,
      calltype: 'function',
      call: 'rootCall',
      assignedTo: 'callResult',
      line: 5,
      parameters: [{
        name: 'input',
        type: 'string',
        value: {
              module: null,
              classOrInterface: null,
              object: null,
              singleton: false,
              calltype: 'function',
              call: 'parse',
              line: 5,
              parameters: [{ name: 'input', type: 'string', value: "'sample'" }],
              'return-type': 'string',
            },
      }],
      'return-type': 'void',
    }]);

    writeFileSync(casePath, [
      "declare function it(name: string, callback: () => void): void;",
      "export const TEST_CASE_METADATA = { title: 'records call arguments and nested expressions', testType: 'internalApi', prompt: { availability: 'available', history: [] } };",
      'function parse(input: string): string { return input; }',
      'function rootCall(input: string, unused?: number): void { void input; }',
      "export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { const callResult: void = rootCall(parse('changed')); }); }",
    ].join('\n'), 'utf8');

    scan(temporaryDirectory, logPath);
    const updatedFlow: TestFlow = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlow;
    assert.deepEqual(allCalls(updatedFlow.calls).map((call: FlowCallT) => call.call), ['rootCall', 'parse']);
    assert.equal(allCalls(updatedFlow.calls).at(-1)?.parameters[0]?.value, "'changed'");
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('test scans Vitest assertion chains with nested call nodes per argument', () => {
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-assertion-'));
  const casesDirectory: string = path.join(temporaryDirectory, 'cases');
  const casePath: string = path.join(casesDirectory, 'chat-workspace-options.case.ts');
  const flowPath: string = path.join(casesDirectory, 'chat-workspace-options.case.flow.json');
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  mkdirSync(casesDirectory);
  writeFileSync(path.join(temporaryDirectory, 'chat-workspace-options.test.ts'), 'export {};\n', 'utf8');
  writeFileSync(path.join(temporaryDirectory, 'chat-workspace-options.ts'), [
    'export interface Workspace { readonly name: string; readonly uri: string; }',
    'export const WORKSPACES: Workspace[] = [',
    "  { uri: 'file:///C:/work/one', name: 'one' },",
    "  { uri: 'file:///C:/work/two', name: 'two' },",
    "  { uri: 'file:///C:/work/three', name: 'three' },",
    '];',
    "export const SECOND_WORKSPACE_URI: string = 'file:///C:/work/two';",
    "export const THIRD_WORKSPACE_URI: string = 'file:///C:/work/three';",
    'export function buildChatPromptOptions(workspaces: Workspace[], selectedFolders: string[], selectedFoldersForAI: string[], projectName?: string): { cwd: string; workFolders: string[] } {',
    '  void workspaces; void selectedFolders; void selectedFoldersForAI; void projectName;',
    "  return { cwd: 'C:/work/two', workFolders: ['C:/work/three'] };",
    '}',
  ].join('\n'), 'utf8');
  writeFileSync(casePath, [
    "import { expect, it } from 'vitest';",
    "import { buildChatPromptOptions, SECOND_WORKSPACE_URI, THIRD_WORKSPACE_URI, WORKSPACES } from '../chat-workspace-options.js';",
    "export const TEST_CASE_METADATA = { title: 'sends the selected AI folder as cwd and all selected folders as work folders', testType: 'internalApi', prompt: { availability: 'available', history: [] } };",
    'export function registerChatWorkspaceOptionsCase(): void {',
    '  it(TEST_CASE_METADATA.title, () => {',
    '    const promptDefaults: object = {',
    "      projectName: 'mock-project',",
    "      relatedFile: '',",
    "      relatedClass: '',",
    "      relatedMember: '' };",
    '    expect(buildChatPromptOptions(WORKSPACES, [THIRD_WORKSPACE_URI], [SECOND_WORKSPACE_URI], \'mock-project\')).toEqual({',
    "      cwd: 'C:/work/two',",
    "      workFolders: ['C:/work/three'],",
    '      ...promptDefaults });',
    '  });',
    '}',
  ].join('\n'), 'utf8');

  try {
    scan(temporaryDirectory, logPath);
    const flow: TestFlow = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlow;
    const assertion: FlowCallT = flow.calls[0]!;
    const expectCall: FlowCallT = assertion.object as FlowCallT;
    const actualCall: FlowCallT = expectCall.parameters[0]!.value as FlowCallT;
    // A chained matcher owns one receiver call, and the expect call owns the invocation used to calculate its actual value. A single expression is stored directly as a node rather than wrapped in an array.
    assert.deepEqual({
      testname: flow.testname,
      testType: flow.testType,
      assertion: {
          module: assertion.module,
          classOrInterface: assertion.classOrInterface,
          singleton: assertion.singleton,
          calltype: assertion.calltype,
          call: assertion.call,
          objectCall: expectCall.call,
          expectModule: expectCall.module,
          expectClass: expectCall.classOrInterface,
          expectReceiver: expectCall.object,
          expectCalltype: expectCall.calltype,
          actualParameter: expectCall.parameters[0]?.name,
          actualType: expectCall.parameters[0]?.type,
          actualCall: actualCall.call,
          actualCallLine: actualCall.line,
          actualModule: actualCall.module,
          actualArgumentNames: actualCall.parameters.map((parameter) => parameter.name),
          actualArgumentValues: actualCall.parameters.map((parameter) => parameter.value),
          expectedArgumentValue: assertion.parameters[0]?.value,
        },
    }, {
      testname: 'sends the selected AI folder as cwd and all selected folders as work folders',
      testType: 'internalApi',
      assertion: {
          module: '@vitest/expect',
          classOrInterface: 'Assertion',
          singleton: false,
          calltype: 'object',
          call: 'toEqual',
          objectCall: 'expect',
          expectModule: '@vitest/expect',
          expectClass: 'Assertion',
          expectReceiver: null,
          expectCalltype: 'module',
          actualParameter: 'actual',
          actualType: '{ cwd: string; workFolders: string[]; }',
          actualCall: 'buildChatPromptOptions',
          actualCallLine: 11,
          actualModule: '../chat-workspace-options.js',
          actualArgumentNames: ['workspaces', 'selectedFolders', 'selectedFoldersForAI', 'projectName'],
          actualArgumentValues: [
            "[\n  { uri: 'file:///C:/work/one', name: 'one' },\n  { uri: 'file:///C:/work/two', name: 'two' },\n  { uri: 'file:///C:/work/three', name: 'three' },\n]",
            '[THIRD_WORKSPACE_URI]',
            '[SECOND_WORKSPACE_URI]',
            "'mock-project'",
          ],
          expectedArgumentValue: "{\n      cwd: 'C:/work/two',\n      workFolders: ['C:/work/three'],\n      ...promptDefaults }",
        },
    });
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('serializes assertion literal values as source strings and retains both Result calls', () => {
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-result-assertions-'));
  const casesDirectory: string = path.join(temporaryDirectory, 'cases');
  const casePath: string = path.join(casesDirectory, 'result-assertions.case.ts');
  const flowPath: string = path.join(casesDirectory, 'result-assertions.case.flow.json');
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  mkdirSync(casesDirectory);
  writeFileSync(path.join(temporaryDirectory, 'result-assertions.test.ts'), 'export {};\n', 'utf8');
  writeFileSync(casePath, [
    "import assert from 'node:assert/strict';",
    "import { ok } from 'neverthrow';",
    'interface WorkspaceSyncRequest { readonly projectName: string; }',
    "const scoped = ok<WorkspaceSyncRequest, Error>({ projectName: 'project-one' });",
    'declare function test(name: string, callback: () => void): void;',
    "export const TEST_CASE_METADATA = { title: 'records Result assertion calls and source literal values', testType: 'internalApi', prompt: { availability: 'available', history: [] } };",
    'test(TEST_CASE_METADATA.title, () => {',
    '  assert.equal(scoped.isOk(), true);',
    '  assert.equal(scoped._unsafeUnwrap().projectName, "project-one");',
    '});',
  ].join('\n'), 'utf8');

  try {
    scan(temporaryDirectory, logPath);
    const flow: TestFlow = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlow;
    assert.equal(flow.testname, 'records Result assertion calls and source literal values');
    assert.equal(flow.testType, 'internalApi');
    assert.deepEqual(flow.calls, [
      {
        module: 'node:assert/strict',
        classOrInterface: null,
        object: 'assert',
        singleton: true,
        calltype: 'module',
        call: 'equal',
        line: 8,
        parameters: [
          {
            name: 'actual',
            type: 'unknown',
            value: {
              module: 'neverthrow',
              classOrInterface: 'Ok',
              object: 'scoped',
              singleton: false,
              calltype: 'object',
              call: 'isOk',
              line: 8,
              parameters: [],
              'return-type': 'boolean',
            },
          },
          { name: 'expected', type: 'boolean', value: 'true' },
        ],
        'return-type': 'void',
      },
      {
        module: 'node:assert/strict',
        classOrInterface: null,
        object: 'assert',
        singleton: true,
        calltype: 'module',
        call: 'equal',
        line: 9,
        parameters: [
          {
            name: 'actual',
            type: 'unknown',
            value: {
              module: null,
              classOrInterface: null,
              object: {
                module: 'neverthrow',
                classOrInterface: 'Ok',
                object: 'scoped',
                singleton: false,
                calltype: 'object',
                call: '_unsafeUnwrap',
                line: 9,
                parameters: [],
                'return-type': 'WorkspaceSyncRequest',
              },
              singleton: false,
              calltype: 'prop',
              call: null,
              property: 'projectName',
              line: 9,
              parameters: [],
              'return-type': 'string',
            },
          },
          { name: 'expected', type: 'string', value: '"project-one"' },
        ],
        'return-type': 'void',
      },
    ]);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('test call metadata records the receiver expression as the object field', () => {
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-object-'));
  const casesDirectory: string = path.join(temporaryDirectory, 'cases');
  const casePath: string = path.join(casesDirectory, 'object.case.ts');
  const flowPath: string = path.join(casesDirectory, 'object.case.flow.json');
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  mkdirSync(casesDirectory);
  writeFileSync(path.join(temporaryDirectory, 'model.test.ts'), 'export {};\n', 'utf8');
  writeFileSync(casePath, [
    "import * as path from 'node:path';",
    "declare function it(name: string, callback: () => void): void;",
    "export const TEST_CASE_METADATA = { title: 'records a module receiver', prompt: { availability: 'available', history: [] } };",
    "export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { path.join('source', 'index.ts'); }); }",
  ].join('\n'), 'utf8');
  try {
    scan(temporaryDirectory, logPath);
    const flow: TestFlow = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlow;
    assert.equal(flow.testType, null);
    const calls: readonly FlowCallT[] = allCalls(flow.calls);
    const pathCall: FlowCallT | undefined = calls.find((call: FlowCallT) => call.call === 'join');
    assert.deepEqual(pathCall, {
      module: 'node:path',
      classOrInterface: 'PlatformPath',
      object: 'path',
      singleton: true,
      calltype: 'module',
      call: 'join',
      line: 4,
      parameters: [
        { name: 'paths', type: 'string', value: "'source'" },
        { name: 'argument2', type: 'string', value: "'index.ts'" },
      ],
      'return-type': 'string',
    });
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('keeps mutable event arrays as assertion arguments in the Codex health flow', () => {
  const fixtureDirectory: string = path.resolve('tests/test-fixtures/mock-codex-health');
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-codex-health-'));
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  const flowRelativePath: string = 'tests/suite/fixture---codexHealth.case.flow.json';
  const expectedFlow: TestFlow = JSON.parse(readFileSync(path.join(fixtureDirectory, flowRelativePath), 'utf8')) as TestFlow;
  cpSync(path.join(fixtureDirectory, 'src'), path.join(temporaryDirectory, 'src'), { recursive: true });
  cpSync(path.join(fixtureDirectory, 'tests'), path.join(temporaryDirectory, 'tests'), { recursive: true });

  try {
    scan(temporaryDirectory, logPath);
    const generatedFlow: TestFlow = JSON.parse(readFileSync(path.join(temporaryDirectory, flowRelativePath), 'utf8')) as TestFlow;
    assert.deepEqual(generatedFlow, expectedFlow);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('omits assert.fail calls from the live visual host flow', () => {
  const fixtureDirectory: string = path.resolve('tests/test-fixtures/mock-live-visual-host');
  const temporaryDirectory: string = mkdtempSync(path.join(process.cwd(), 'temptest_flow-live-visual-host-'));
  const logPath: string = path.join(temporaryDirectory, 'scanner.log');
  const flowRelativePath: string = 'tests/suite/fixture---liveVisualHost.case.flow.json';
  cpSync(path.join(fixtureDirectory, 'tests'), path.join(temporaryDirectory, 'tests'), { recursive: true });

  try {
    scan(temporaryDirectory, logPath);
    const flow: TestFlow = JSON.parse(readFileSync(path.join(temporaryDirectory, flowRelativePath), 'utf8')) as TestFlow;
    const calls: readonly FlowCallT[] = allCalls(flow.calls);
    assert.equal(flow.testname, 'reads the live visual host workspace');
    assert.equal(flow.testType, 'vscodeHostIntegration');
    assert.deepEqual(calls.map((call: FlowCallT) => call.call), ['timeout', 'equal']);
    assert.equal(calls.some((call: FlowCallT) => call.call === 'fail'), false);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
