import type { TestFlowCall } from '@codaigram/bridge-protocol/test-flow';

const EXPECT_MATCHER_PATTERN: RegExp = /^to(?:Be|Equal|StrictEqual|Contain|Match|Throw|Have|BeDefined|BeUndefined|BeNull|BeTruthy|BeFalsy|BeGreaterThan|BeLessThan|BeInstanceOf|BeCloseTo)/u;
const CHAI_MATCHER_NAMES: ReadonlySet<string> = new Set([
  'a',
  'above',
  'an',
  'below',
  'contain',
  'deepEqual',
  'equal',
  'eql',
  'exist',
  'exists',
  'false',
  'include',
  'length',
  'match',
  'members',
  'null',
  'ok',
  'property',
  'throw',
  'true',
  'undefined',
  'within',
]);
const SHOULD_MATCHER_NAMES: ReadonlySet<string> = new Set([
  'be',
  'contain',
  'deepEqual',
  'equal',
  'eql',
  'exist',
  'have',
  'match',
  'ok',
  'throw',
]);
const STANDALONE_ASSERTION_NAMES: ReadonlySet<string> = new Set([
  'deepEqual',
  'doesNotReject',
  'doesNotThrow',
  'equal',
  'fail',
  'ifError',
  'match',
  'notDeepEqual',
  'notEqual',
  'notStrictEqual',
  'ok',
  'rejects',
  'strictEqual',
  'throws',
]);

// UNTRUST-ALLOW-NULLISH: Flow metadata uses null to encode calls without a receiver; retaining this protocol sentinel lets formatting distinguish absent receivers from empty receiver names.
const NO_RECEIVER: null = null;

export class AssertionsPretifier {
  public pretify(call: TestFlowCall): string {
    if (!this.isAssertion(typeof call.object === 'string' ? call.object : NO_RECEIVER, call.call))
      return this.callExpression(call);
    if (call.module === 'node:assert/strict' && call.call === 'equal') {
      const actualParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'actual') ?? call.parameters[0];
      const expectedParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'expected') ?? call.parameters[1];
      if (actualParameter && expectedParameter && typeof actualParameter.value === 'string' && typeof expectedParameter.value === 'number')
        return `${actualParameter.value} === ${expectedParameter.value}`;
    }
    const assertionParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'actual') ?? call.parameters[0];
    if (!assertionParameter)
      return this.callExpression(call);
    const actualValue: TestFlowCall['parameters'][number]['value'] = assertionParameter.value;
    if (Array.isArray(actualValue) && actualValue.length === 1 && this.isFlowCall(actualValue[0]))
      return this.callExpression(actualValue[0]);
    if (this.isFlowCall(actualValue))
      return this.callExpression(actualValue);
    return typeof actualValue === 'string' ? actualValue : this.callExpression(call);
  }

  public isAssertion(objName: string | typeof NO_RECEIVER, callName: string): boolean {
    if (objName === 'assert' || objName?.endsWith('.assert') === true)
      return true;
    if (objName === NO_RECEIVER && (callName.startsWith('assert') || callName === 'expect' || STANDALONE_ASSERTION_NAMES.has(callName)))
      return true;
    if (objName?.startsWith('expect(') === true)
      return EXPECT_MATCHER_PATTERN.test(callName) || CHAI_MATCHER_NAMES.has(callName);
    if (objName === 'should' || /(?:^|\.)should(?:\.|$)/u.test(objName ?? ''))
      return SHOULD_MATCHER_NAMES.has(callName);
    return false;
  }

  private callExpression(call: TestFlowCall): string {
    const receiver: string = this.receiverName(call.object);
    return receiver.length > 0 ? `${receiver}.${call.call}()` : `${call.call}()`;
  }

  private receiverName(receiver: TestFlowCall['object']): string {
    if (typeof receiver === 'string')
      return receiver;
    if (receiver === NO_RECEIVER)
      return '';
    return this.callExpression(receiver);
  }

  private isFlowCall(value: unknown): value is TestFlowCall {
    return typeof value === 'object' && value !== NO_RECEIVER && 'call' in value && typeof value.call === 'string';
  }
}

