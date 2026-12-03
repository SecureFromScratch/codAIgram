import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

type FlowCallT = {
  readonly module: string | null;
  readonly classOrInterface: string | null;
  readonly object: string | null | FlowCallT;
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly line: number;
  readonly parameters: readonly { readonly name: string; readonly type: string; readonly value: string | number | boolean | null | FlowCallT | readonly FlowCallT[] }[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
};

type TestFlowT = {
  readonly testname: string;
  readonly testType: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | null;
  readonly calls: readonly FlowCallT[];
};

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
  return calls.flatMap((call: FlowCallT) => [
    call,
    ...(typeof call.object === 'object' && call.object !== null ? allCalls([call.object]) : []),
    ...call.parameters.flatMap((parameter) => Array.isArray(parameter.value)
      ? allCalls(parameter.value)
      : typeof parameter.value === 'object' && parameter.value !== null
        ? allCalls([parameter.value])
        : []),
  ]);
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
    "export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { rootCall(parse('sample')); }); }",
  ].join('\n'), 'utf8');

  try {
    scan(temporaryDirectory, logPath);
    const firstFlow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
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
          parameters: [{ name: 'input', type: 'string', value: 'sample' }],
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
      "export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { rootCall(parse('changed')); }); }",
    ].join('\n'), 'utf8');

    scan(temporaryDirectory, logPath);
    const updatedFlow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
    assert.deepEqual(allCalls(updatedFlow.calls).map((call: FlowCallT) => call.call), ['rootCall', 'parse']);
    assert.equal(allCalls(updatedFlow.calls).at(-1)?.parameters[0]?.value, 'changed');
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('test scans Vitest assertion chains with one nested call object per argument', () => {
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
    const flow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
    const assertion: FlowCallT = flow.calls[0]!;
    const expectCall: FlowCallT = assertion.object as FlowCallT;
    const actualCall: FlowCallT = expectCall.parameters[0]!.value as FlowCallT;
    // A chained matcher owns one receiver call, and the expect call owns the invocation used to calculate its actual value. Singular calls remain objects so the generated flow mirrors that expression tree without an unnecessary array wrapper.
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
          'mock-project',
        ],
        expectedArgumentValue: "{\n      cwd: 'C:/work/two',\n      workFolders: ['C:/work/three'],\n      ...promptDefaults }",
      },
    });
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
    const flow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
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
        { name: 'paths', type: 'string', value: 'source' },
        { name: 'argument2', type: 'string', value: 'index.ts' },
      ],
      'return-type': 'string',
    });
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
