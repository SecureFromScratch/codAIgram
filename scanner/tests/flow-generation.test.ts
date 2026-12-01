import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

type FlowCallT = {
  readonly module: string | null;
  readonly classOrInterface: string | null;
  readonly object: string | null;
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly parameters: readonly { readonly name: string; readonly type: string }[];
  readonly 'return-type': string;
  readonly subcalls?: readonly FlowCallT[];
  readonly recursiveCall?: readonly string[];
};

type TestFlowT = {
  readonly testname: string;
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
  return calls.flatMap((call: FlowCallT) => [call, ...allCalls(call.subcalls ?? [])]);
}

test('test scans generate and refresh bounded recursive call-flow JSON beside each case file', () => {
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
    "export const TEST_CASE_METADATA = { title: 'records a recursive call flow', prompt: { availability: 'available', history: [] } };",
    'function rootCall(): void { innerCall(); }',
    'function innerCall(): void { rootCall(); }',
    'export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { rootCall(); }); }',
  ].join('\n'), 'utf8');

  try {
    scan(temporaryDirectory, logPath);
    const firstFlow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
    assert.equal(firstFlow.testname, 'records a recursive call flow');
    assert.deepEqual(firstFlow.calls, [{
      module: null,
      classOrInterface: null,
      object: null,
      singleton: false,
      calltype: 'function',
      call: 'rootCall',
      parameters: [],
      'return-type': 'void',
      subcalls: [{
        module: null,
        classOrInterface: null,
        object: null,
        singleton: false,
        calltype: 'function',
        call: 'innerCall',
        parameters: [],
        'return-type': 'void',
        subcalls: [{ module: null, classOrInterface: null, object: null, singleton: false, calltype: 'function', call: 'rootCall', parameters: [], 'return-type': 'void', recursiveCall: ['rootCall'] }],
      }],
    }]);

    writeFileSync(casePath, [
      "declare function it(name: string, callback: () => void): void;",
      "export const TEST_CASE_METADATA = { title: 'records a recursive call flow', prompt: { availability: 'available', history: [] } };",
      'function rootCall(): void { changedCall(); }',
      'function changedCall(): void { rootCall(); }',
      'export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { rootCall(); }); }',
    ].join('\n'), 'utf8');

    scan(temporaryDirectory, logPath);
    const updatedFlow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
    assert.deepEqual(allCalls(updatedFlow.calls).map((call: FlowCallT) => call.call), ['rootCall', 'changedCall', 'rootCall']);
    assert.deepEqual(allCalls(updatedFlow.calls).at(-1)?.recursiveCall, ['rootCall']);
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
    "function createPath(): string { return path.join('source', 'index.ts'); }",
    'export function registerCase(): void { it(TEST_CASE_METADATA.title, () => { createPath(); }); }',
  ].join('\n'), 'utf8');
  try {
    scan(temporaryDirectory, logPath);
    const flow: TestFlowT = JSON.parse(readFileSync(flowPath, 'utf8')) as TestFlowT;
    const calls: readonly FlowCallT[] = allCalls(flow.calls);
    const pathCall: FlowCallT | undefined = calls.find((call: FlowCallT) => call.call === 'join');
    assert.deepEqual(pathCall, {
      module: 'node:path',
      classOrInterface: 'PlatformPath',
      object: 'path',
      singleton: true,
      calltype: 'module',
      call: 'join',
      parameters: [{ name: 'paths', type: 'string[]' }],
      'return-type': 'string',
    });
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
