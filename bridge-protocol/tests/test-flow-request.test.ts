import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSafeTestFlowPath, isTestFlow } from '../dist/testFlow.js';

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: { availability: string; history: { when: string; text: string }[] };
} = {
  title: 'validates a workspace-scoped request to read a test flow',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      {
        when: '2026/11/29 00:00',
        text: 'Add a bridge protocol contract for reading a generated test flow using its selected workspace folder and relative path.',
      },
    ],
  },
};

test(TEST_CASE_METADATA.title, () => {
  assert.equal(isSafeTestFlowPath('source project/cases/sample case.flow.json'), true);
  assert.equal(isSafeTestFlowPath('../outside.case.flow.json'), false);
  assert.equal(isSafeTestFlowPath('C:/outside/sample.case.flow.json'), false);
  assert.equal(isSafeTestFlowPath('tests/../outside.case.flow.json'), false);
  assert.equal(isSafeTestFlowPath('tests/cases/sample.json'), false);

  const call = (name: string, nested: Record<string, unknown> = {}): Record<string, unknown> => ({
    module: null,
    classOrInterface: null,
    object: null,
    singleton: false,
    calltype: 'function',
    call: name,
    parameters: [],
    'return-type': 'void',
    ...nested,
  });
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [call('leaf')] })] }), true);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('join', { module: 'node:path', classOrInterface: 'PlatformPath', object: 'path' })] }), true);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('join', { object: 42 })] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { recursiveCall: ['root'] })] }), true);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [call('leaf', { recursiveCall: ['missing'] })] })] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [call('leaf', { recursiveCall: ['root'] })] })] }), true);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [call('child', { subcalls: [call('leaf', { recursiveCall: ['root', 'child'] })] })] })] }), true);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [call('leaf', { recursiveCall: ['root', 'missing'] })] })] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { recursiveCall: [] })] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('root', { subcalls: [], recursiveCall: ['root'] })] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [{ call: 'legacyOpaqueCall' }] }), false);
  assert.equal(isTestFlow({ testname: 'sample', calls: [call('invalid', { parameters: [{ name: 'x', type: '' }] })] }), false);
  assert.equal(isTestFlow({ testname: '', calls: [] }), false);

});
