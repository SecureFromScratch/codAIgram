import type { UnknownJsonRecord } from '@codaigram/shared/unknown-json-record';
import { isSafePath, RELATIVE } from '@codaigram/shared/file-and-path';

export interface TestFlowCall {
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a module using JSON null. Retaining this explicit sentinel preserves stored flow compatibility and distinguishes an absent module from an empty module name.
  readonly module: string | null;
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a class using JSON null. This sentinel is part of the existing persisted schema and cannot be replaced by an optional field without changing the protocol.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a receiver using JSON null. Keeping the sentinel preserves the scanner's serialized format and distinguishes a missing receiver from a named one.
  readonly object: TestFlowCallReceiverT;
  // UNTRUST-ALLOW-BOOLEAN: The flow JSON schema uses this historical boolean field to indicate the invocation mode. Replacing it with a string enum would break persisted flow files and bridge consumers; the adjacent calltype identifies the other invocation variants.
  readonly singleton: boolean;
  readonly calltype: TestFlowCallTypeT;
  readonly call: string;
  readonly assignedTo?: string;
  // The 1-based source line where the call expression starts.
  readonly line: number;
  readonly parameters: readonly TestFlowParameter[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
}

export interface TestFlowProperty {
  // UNTRUST-ALLOW-NULLISH: Property flow nodes use explicit null values for the module, class, and call fields because these properties do not apply to a property access. Keeping the literal sentinels makes the serialized flow shape unambiguous and preserves compatibility with stored test flows.
  readonly module: null;
  // UNTRUST-ALLOW-NULLISH: A property access is not declared by a class or interface in the flow record, so null marks the class field as inapplicable while preserving the persisted JSON shape.
  readonly classOrInterface: null;
  readonly object: string | TestFlowNodeT;
  readonly singleton: false;
  readonly calltype: 'prop';
  // UNTRUST-ALLOW-NULLISH: A property access is not a method call, so its serialized call field is null. The separate property field carries the accessed member name and this explicit sentinel preserves the flow JSON contract.
  readonly call: null;
  readonly property: string;
  readonly line: number;
  readonly parameters: readonly [];
  readonly 'return-type': string;
}

export type TestFlowNodeT = TestFlowCall | TestFlowProperty;
export type TestFlowCallTypeT = 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
// UNTRUST-ALLOW-NULLISH: Generated flow JSON uses null for tests whose kind is unknown; preserving that persisted sentinel is required to keep existing flow files compatible.
export type TestFlowTypeT = 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | null;

export interface TestFlowParameter {
  readonly name: string;
  readonly type: string;
  readonly value: TestFlowParameterValueT;
}

// UNTRUST-ALLOW-NULLISH: The persisted flow format serializes calls without receiver objects as null; an empty string is not equivalent because it is invalid as a receiver, and omitting the field would change existing flow JSON.
export type TestFlowCallReceiverT = string | null | TestFlowNodeT;
export type TestFlowParameterValueT = string | TestFlowNodeT;

export interface TestFlow {
  readonly testname: string;
  // UNTRUST-ALLOW-NULLISH: Flow generation writes null when the scanner cannot classify a test. This value is deliberately part of the persisted wire contract so older flow files remain valid.
  readonly testType: TestFlowTypeT;
  readonly calls: readonly TestFlowCall[];
}
export function isSafeTestFlowPath(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('.flow.json') && isSafePath(value, RELATIVE);
}
export function isTestFlow(value: unknown): value is TestFlow {
  // UNTRUST-ALLOW-NULLISH: The bridge can return arbitrary JSON, including null; reject it before checking the schema fields so untrusted responses never cause property access failures.
  if (!value || typeof value !== 'object' || !('testname' in value) || typeof value.testname !== 'string' || value.testname.length === 0 || !('testType' in value) || !isTestType(value.testType) || !('calls' in value) || !Array.isArray(value.calls))
    return false;
  let visitedCalls: number = 0;
  const knownRoutes: Set<string> = new Set<string>();
  function isNode(candidate: unknown, depth: number, parentRoute: readonly string[]): candidate is TestFlowNodeT {
    visitedCalls += 1;
    // UNTRUST-ALLOW-NULLISH: Each call node comes from untrusted JSON and may be null; reject null before reading its fields while recursively validating the flow tree.
    if (visitedCalls > 10000 || depth > 100 || typeof candidate !== 'object' || candidate === null)
      return false;
    const callObject: UnknownJsonRecord = candidate as UnknownJsonRecord;
    const requiredKeys: readonly string[] = ['module', 'classOrInterface', 'object', 'singleton', 'calltype', 'call', 'line', 'parameters', 'return-type'];
    const isProperty: boolean = callObject.calltype === 'prop';
    const allowedKeys: ReadonlySet<string> = new Set([...requiredKeys, 'recursiveCall', 'assignedTo', ...(isProperty ? ['property'] : [])]);
    if (Object.keys(callObject).some((key: string): boolean => !allowedKeys.has(key)))
      return false;
    if (!requiredKeys.every((key: string): boolean => key in callObject))
      return false;
    // UNTRUST-ALLOW-NULLISH: A null module is a valid marker for calls made without a module in the persisted flow JSON contract; retain that sentinel while validating every non-null module value before accepting untrusted input.
    if (callObject.module !== null && (typeof callObject.module !== 'string' || callObject.module.length === 0))
      return false;
    // UNTRUST-ALLOW-NULLISH: A null class name marks calls that do not belong to a class in the persisted flow JSON contract; preserve that distinction while validating every non-null class name before accepting untrusted input.
    if (callObject.classOrInterface !== null && (typeof callObject.classOrInterface !== 'string' || callObject.classOrInterface.length === 0))
      return false;
    // UNTRUST-ALLOW-NULLISH: A null receiver is the persisted flow contract marker for static or module calls that have no receiver object; validate present receivers separately and preserve this explicit absence value.
    if (callObject.object !== null && (typeof callObject.object === 'string' ? callObject.object.length === 0 : typeof callObject.object !== 'object'))
      return false;
    if (typeof callObject.singleton !== 'boolean')
      return false;
    if (typeof callObject.line !== 'number' || !Number.isSafeInteger(callObject.line) || callObject.line < 1)
      return false;
    if (isProperty) {
      // UNTRUST-ALLOW-NULLISH: A property-access node has no method-call name; its property field is the sole member-name field in the wire shape, and the explicit null sentinel preserves the serialized contract.
      if (callObject.call !== null) return false;
      if (typeof callObject.property !== 'string' || callObject.property.length === 0) return false;
      // UNTRUST-ALLOW-NULLISH: Property-access nodes do not belong to a module; null records that the module field is inapplicable in the persisted flow format.
      if (callObject.module !== null) return false;
      // UNTRUST-ALLOW-NULLISH: Property-access nodes do not belong to a class or interface; null records that this field is inapplicable in the persisted flow format.
      if (callObject.classOrInterface !== null) return false;
      if (callObject.singleton !== false || 'recursiveCall' in callObject || 'assignedTo' in callObject || !Array.isArray(callObject.parameters) || callObject.parameters.length !== 0) return false;
      // UNTRUST-ALLOW-NULLISH: Property access must identify the receiver whose property is read; null would mean the flow omits the receiver and is invalid for this node kind.
      if (callObject.object === null) return false;
    } else if (typeof callObject.call !== 'string' || callObject.call.length === 0 || callObject.calltype !== 'static' && callObject.calltype !== 'this' && callObject.calltype !== 'object' && callObject.calltype !== 'module' && callObject.calltype !== 'indirect' && callObject.calltype !== 'function' || 'property' in callObject || 'assignedTo' in callObject && (typeof callObject.assignedTo !== 'string' || callObject.assignedTo.length === 0)) {
      return false;
    }
    if (typeof callObject['return-type'] !== 'string' || callObject['return-type'].length === 0)
      return false;
    const currentRoute: readonly string[] = isProperty ? parentRoute : [...parentRoute, callObject.call as string];
    if (!isProperty && 'recursiveCall' in callObject) {
      if (!Array.isArray(callObject.recursiveCall) || callObject.recursiveCall.length === 0 || callObject.recursiveCall.length > 100 || !callObject.recursiveCall.every((item: unknown): boolean => typeof item === 'string' && item.length > 0))
        return false;
      const recursiveRoute: string = JSON.stringify(callObject.recursiveCall);
      return knownRoutes.has(recursiveRoute) || recursiveRoute === JSON.stringify(currentRoute);
    }
    if (!isProperty) knownRoutes.add(JSON.stringify(currentRoute));
    // UNTRUST-ALLOW-NULLISH: A null receiver denotes a call without an object in the flow wire format; this guard excludes it before recursively validating a receiver that is present.
    if (typeof callObject.object === 'object' && callObject.object !== null && !isNode(callObject.object, depth + 1, currentRoute))
      return false;
    if (!Array.isArray(callObject.parameters) || !callObject.parameters.every((parameter: unknown): boolean => isParameter(parameter, depth, currentRoute, isNode)))
      return false;
    return true;
  }
  function isCall(candidate: unknown, depth: number, parentRoute: readonly string[]): candidate is TestFlowCall {
    return isNode(candidate, depth, parentRoute) && candidate.calltype !== 'prop';
  }
  return Object.keys(value).every((key: string): boolean => key === 'testname' || key === 'testType' || key === 'calls') && value.calls.length <= 10000 && value.calls.every((call: unknown): boolean => isCall(call, 0, []));
}

function isParameter(
  candidate: unknown,
  depth: number,
  route: readonly string[],
  validateNode: (candidate: unknown, depth: number, parentRoute: readonly string[]) => candidate is TestFlowNodeT,
): candidate is TestFlowParameter {
  // UNTRUST-ALLOW-NULLISH: The flow reader accepts arbitrary JSON from a workspace file; reject null before accessing parameter properties so malformed persisted input cannot cause unsafe property reads.
  if (typeof candidate !== 'object' || candidate === null)
    return false;
  const parameter: UnknownJsonRecord = candidate as UnknownJsonRecord;
  if (Object.keys(parameter).some((key: string): boolean => key !== 'name' && key !== 'type' && key !== 'value'))
    return false;
  if (typeof parameter.name !== 'string' || parameter.name.length === 0 || typeof parameter.type !== 'string' || parameter.type.length === 0 || !('value' in parameter))
    return false;
  const parameterRepresentation: unknown = parameter.value;
  if (typeof parameterRepresentation === 'string') return true;
  return typeof parameterRepresentation === 'object' && parameterRepresentation !== null && !Array.isArray(parameterRepresentation) && validateNode(parameterRepresentation, depth + 1, route);
}
function isTestType(value: unknown): value is TestFlowTypeT {
  // UNTRUST-ALLOW-NULLISH: Null is the persisted test-kind marker for unclassified tests; replacing it with an omitted field or empty string would change stored JSON and would incorrectly assign a category, so validation must accept this sentinel.
  return value === null || value === 'webapi' || value === 'internalApi' || value === 'playwright' || value === 'vscodeApiMock' || value === 'vscodeHostIntegration';
}
