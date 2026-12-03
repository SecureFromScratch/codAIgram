export interface TestFlowCall {
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a module using JSON null. Retaining this explicit sentinel preserves stored flow compatibility and distinguishes an absent module from an empty module name.
  readonly module: string | null;
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a class using JSON null. This sentinel is part of the existing persisted schema and cannot be replaced by an optional field without changing the protocol.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: The generated flow file format represents calls without a receiver using JSON null. Keeping the sentinel preserves the scanner's serialized format and distinguishes a missing receiver from a named one.
  readonly object: string | null | TestFlowCall;
  // UNTRUST-ALLOW-BOOLEAN: The flow JSON schema uses this historical boolean field to indicate the invocation mode. Replacing it with a string enum would break persisted flow files and bridge consumers; the adjacent calltype identifies the other invocation variants.
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  // The 1-based source line where the call expression starts.
  readonly line: number;
  readonly parameters: readonly TestFlowParameter[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
}

export interface TestFlowParameter {
  readonly name: string;
  readonly type: string;
  // UNTRUST-ALLOW-NULLISH: Flow arguments may contain literal JSON null as a meaningful test value, while the same field also supports nested calls; both representations must remain available in the persisted protocol.
  readonly value: string | number | boolean | null | TestFlowCall | readonly TestFlowCall[];
}

interface JsonObject {
  readonly [key: string]: unknown;
}
export interface TestFlow {
  readonly testname: string;
  // UNTRUST-ALLOW-NULLISH: Flow generation writes null when the scanner cannot classify a test. This value is deliberately part of the persisted wire contract so older flow files remain valid.
  readonly testType: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | null;
  readonly calls: readonly TestFlowCall[];
}
export function isSafeTestFlowPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1024 || !value.endsWith('.flow.json') || value.startsWith('/') || value.includes('\\') || value.includes(':') || !/^[\x20-\x7e]+$/u.test(value))
    return false;
  return value.split('/').every((segment: string): boolean => segment.length > 0 && segment !== '.' && segment !== '..');
}
export function isTestFlow(value: unknown): value is TestFlow {
  // UNTRUST-ALLOW-NULLISH: The bridge can return arbitrary JSON, including null; reject it before checking the schema fields so untrusted responses never cause property access failures.
  if (typeof value !== 'object' || value === null || !('testname' in value) || typeof value.testname !== 'string' || value.testname.length === 0 || !('testType' in value) || !isTestType(value.testType) || !('calls' in value) || !Array.isArray(value.calls))
    return false;
  let visitedCalls: number = 0;
  const knownRoutes: Set<string> = new Set<string>();
  function isCall(candidate: unknown, depth: number, parentRoute: readonly string[]): candidate is TestFlowCall {
    visitedCalls += 1;
    // UNTRUST-ALLOW-NULLISH: Each call node comes from untrusted JSON and may be null; reject null before reading its fields while recursively validating the flow tree.
    if (visitedCalls > 10000 || depth > 100 || typeof candidate !== 'object' || candidate === null)
      return false;
    const callObject: JsonObject = candidate as JsonObject;
    if (typeof callObject.call !== 'string' || callObject.call.length === 0)
      return false;
    const requiredKeys: readonly string[] = ['module', 'classOrInterface', 'object', 'singleton', 'calltype', 'call', 'line', 'parameters', 'return-type'];
    const allowedKeys: ReadonlySet<string> = new Set([...requiredKeys, 'recursiveCall']);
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
    if (callObject.calltype !== 'static' && callObject.calltype !== 'this' && callObject.calltype !== 'object' && callObject.calltype !== 'module' && callObject.calltype !== 'indirect' && callObject.calltype !== 'function')
      return false;
    if (typeof callObject['return-type'] !== 'string' || callObject['return-type'].length === 0)
      return false;
    const currentRoute: readonly string[] = [...parentRoute, callObject.call];
    if ('recursiveCall' in callObject) {
      if (!Array.isArray(callObject.recursiveCall) || callObject.recursiveCall.length === 0 || callObject.recursiveCall.length > 100 || !callObject.recursiveCall.every((item: unknown): boolean => typeof item === 'string' && item.length > 0))
        return false;
      const recursiveRoute: string = JSON.stringify(callObject.recursiveCall);
      return knownRoutes.has(recursiveRoute) || recursiveRoute === JSON.stringify(currentRoute);
    }
    knownRoutes.add(JSON.stringify(currentRoute));
    // UNTRUST-ALLOW-NULLISH: A null receiver denotes a call without an object in the flow wire format; this guard excludes it before recursively validating a receiver that is present.
    if (typeof callObject.object === 'object' && callObject.object !== null && !isCall(callObject.object, depth + 1, currentRoute))
      return false;
    if (!Array.isArray(callObject.parameters) || !callObject.parameters.every((parameter: unknown): boolean => isParameter(parameter, depth, currentRoute, isCall)))
      return false;
    return true;
  }
  return Object.keys(value).every((key: string): boolean => key === 'testname' || key === 'testType' || key === 'calls') && value.calls.length <= 10000 && value.calls.every((call: unknown): boolean => isCall(call, 0, []));
}

function isParameter(
  candidate: unknown,
  depth: number,
  route: readonly string[],
  validateCall: (candidate: unknown, depth: number, parentRoute: readonly string[]) => candidate is TestFlowCall,
): candidate is TestFlowParameter {
  // UNTRUST-ALLOW-NULLISH: The flow reader accepts arbitrary JSON from a workspace file; reject null before accessing parameter properties so malformed persisted input cannot cause unsafe property reads.
  if (typeof candidate !== 'object' || candidate === null)
    return false;
  const parameter: JsonObject = candidate as JsonObject;
  if (Object.keys(parameter).some((key: string): boolean => key !== 'name' && key !== 'type' && key !== 'value'))
    return false;
  if (typeof parameter.name !== 'string' || parameter.name.length === 0 || typeof parameter.type !== 'string' || parameter.type.length === 0 || !('value' in parameter))
    return false;
  const value: unknown = parameter.value;
  // UNTRUST-ALLOW-NULLISH: JSON null is an allowed literal test argument, so accepting it here preserves the flow format while other object values are recursively validated as nested calls.
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null)
    return true;
  if (typeof value === 'object' && !Array.isArray(value)) return validateCall(value, depth + 1, route);
  return Array.isArray(value) && value.length <= 10000 && value.every((item: unknown): boolean => validateCall(item, depth + 1, route));
}
function isTestType(value: unknown): value is TestFlow['testType'] {
  return value === null || value === 'webapi' || value === 'internalApi' || value === 'playwright' || value === 'vscodeApiMock' || value === 'vscodeHostIntegration';
}
