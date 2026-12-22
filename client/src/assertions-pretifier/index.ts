import type { ArchitecturalModule } from '../architecture/index';
import type { TestFlowCall, TestFlowNodeT, TestFlowProperty } from '../bridge-protocol/index';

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
    if (call.module === 'node:assert' && (call.call === 'deepStrictEqual' || call.call === 'strictEqual')) {
      const actualParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'actual') ?? call.parameters[0];
      const expectedParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'expected') ?? call.parameters[1];
      if (actualParameter && expectedParameter) {
        const actualExpression: string = this.parameterExpression(actualParameter.value);
        const expectedExpression: string = this.parameterExpression(expectedParameter.value);
        const spacing: string = call.call === 'strictEqual' ? ' ' : '';
        return `${actualExpression} === ${spacing}${expectedExpression}`;
      }
    }
    if (call.module === 'node:assert/strict' && call.call === 'equal') {
      const actualParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'actual') ?? call.parameters[0];
      const expectedParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'expected') ?? call.parameters[1];
      if (actualParameter && expectedParameter && typeof expectedParameter.value === 'string') {
        if (typeof actualParameter.value === 'string')
          return `${actualParameter.value} === ${expectedParameter.value}`;
        if (this.isFlowNode(actualParameter.value) && actualParameter.value.calltype === 'prop')
          return `${this.propertyExpression(actualParameter.value)} === ${expectedParameter.value}`;
      }
    }
    const assertionParameter: TestFlowCall['parameters'][number] | undefined = call.parameters.find((parameter: TestFlowCall['parameters'][number]) : boolean => parameter.name === 'actual') ?? call.parameters[0];
    if (!assertionParameter)
      return this.callExpression(call);
    const actualArgument: TestFlowCall['parameters'][number]['value'] = assertionParameter.value;
    if (typeof actualArgument === 'string') return actualArgument;
    return actualArgument.calltype === 'prop'
      ? this.propertyExpression(actualArgument)
      : this.callExpression(actualArgument);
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

  private parameterExpression(value: TestFlowCall['parameters'][number]['value']): string {
    if (typeof value === 'string') return value;
    return value.calltype === 'prop'
      ? this.propertyExpression(value)
      : this.callExpression(value);
  }

  private receiverName(receiver: TestFlowCall['object']): string {
    if (typeof receiver === 'string')
      return receiver;
    if (receiver === NO_RECEIVER)
      return '';
    return receiver.calltype === 'prop'
      ? this.propertyExpression(receiver)
      : this.callExpression(receiver);
  }

  private propertyExpression(property: TestFlowProperty): string {
    const isUnsafeUnwrap: boolean = typeof property.object === 'object' && property.object.calltype === 'object' && property.object.call === '_unsafeUnwrap';
    const base: string = isUnsafeUnwrap && typeof property.object === 'object'
      ? this.receiverName(property.object.object)
      : this.receiverName(property.object);
    return base.length > 0 ? `${base}.${property.property}` : property.property;
  }

  private isFlowNode(value: unknown): value is TestFlowNodeT {
    return typeof value === 'object' && value !== null && 'calltype' in value && (value.calltype === 'prop' || 'call' in value && typeof value.call === 'string');
  }
}


export declare abstract class AssertionsPretifierModule extends ArchitecturalModule {}
