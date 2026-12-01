export interface TestFlowCall {
  readonly module: string | null;
  readonly classOrInterface: string | null;
  readonly object: string | null;
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly parameters: readonly { readonly name: string; readonly type: string }[];
  readonly 'return-type': string;
  readonly subcalls?: readonly TestFlowCall[];
  readonly recursiveCall?: readonly string[];
}

export interface TestFlow {
  readonly testname: string;
  readonly calls: readonly TestFlowCall[];
}

export function isSafeTestFlowPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1024 || !value.endsWith('.flow.json') || value.startsWith('/') || value.includes('\\') || value.includes(':') || !/^[\x20-\x7e]+$/u.test(value)) return false;
  return value.split('/').every((segment: string) => segment.length > 0 && segment !== '.' && segment !== '..');
}

export function isTestFlow(value: unknown): value is TestFlow {
  // UNTRUST-ALLOW-NULLISH: The bridge can return arbitrary JSON, including null; reject it before checking the schema fields so untrusted responses never cause property access failures.
  if (typeof value !== 'object' || value === null || !('testname' in value) || typeof value.testname !== 'string' || value.testname.length === 0 || !('calls' in value) || !Array.isArray(value.calls)) return false;
  let visitedCalls: number = 0;
  const knownRoutes: Set<string> = new Set<string>();
  function isCall(candidate: unknown, depth: number, parentRoute: readonly string[]): candidate is TestFlowCall {
    visitedCalls += 1;
    // UNTRUST-ALLOW-NULLISH: Each call node comes from untrusted JSON and may be null; reject null before reading its fields while recursively validating the flow tree.
    if (visitedCalls > 10_000 || depth > 100 || typeof candidate !== 'object' || candidate === null) return false;
    const callObject: Record<string, unknown> = candidate as Record<string, unknown>;
    if (typeof callObject.call !== 'string' || callObject.call.length === 0) return false;
    const requiredKeys: readonly string[] = ['module', 'classOrInterface', 'object', 'singleton', 'calltype', 'call', 'parameters', 'return-type'];
    const allowedKeys: ReadonlySet<string> = new Set([...requiredKeys, 'subcalls', 'recursiveCall']);
    if (Object.keys(callObject).some((key: string) => !allowedKeys.has(key))) return false;
    if (!requiredKeys.every((key: string) => key in callObject)) return false;
    if (callObject.module !== null && (typeof callObject.module !== 'string' || callObject.module.length === 0)) return false;
    if (callObject.classOrInterface !== null && (typeof callObject.classOrInterface !== 'string' || callObject.classOrInterface.length === 0)) return false;
    if (callObject.object !== null && (typeof callObject.object !== 'string' || callObject.object.length === 0)) return false;
    if (typeof callObject.singleton !== 'boolean') return false;
    if (callObject.calltype !== 'static' && callObject.calltype !== 'this' && callObject.calltype !== 'object' && callObject.calltype !== 'module' && callObject.calltype !== 'indirect' && callObject.calltype !== 'function') return false;
    if (!Array.isArray(callObject.parameters) || !callObject.parameters.every((parameter: unknown) => typeof parameter === 'object' && parameter !== null && Object.keys(parameter).every((key: string) => key === 'name' || key === 'type') && 'name' in parameter && typeof parameter.name === 'string' && parameter.name.length > 0 && 'type' in parameter && typeof parameter.type === 'string' && parameter.type.length > 0)) return false;
    if (typeof callObject['return-type'] !== 'string' || callObject['return-type'].length === 0) return false;
    if ('subcalls' in callObject && 'recursiveCall' in callObject) return false;
    const currentRoute: readonly string[] = [...parentRoute, callObject.call];
    if ('recursiveCall' in callObject) {
      if (!Array.isArray(callObject.recursiveCall) || callObject.recursiveCall.length === 0 || callObject.recursiveCall.length > 100 || !callObject.recursiveCall.every((item: unknown) => typeof item === 'string' && item.length > 0)) return false;
      const recursiveRoute: string = JSON.stringify(callObject.recursiveCall);
      return knownRoutes.has(recursiveRoute) || recursiveRoute === JSON.stringify(currentRoute);
    }
    knownRoutes.add(JSON.stringify(currentRoute));
    if ('subcalls' in callObject) return Array.isArray(callObject.subcalls) && callObject.subcalls.length <= 10_000 && callObject.subcalls.every((item: unknown) => isCall(item, depth + 1, currentRoute));
    return true;
  }
  return Object.keys(value).every((key: string) => key === 'testname' || key === 'calls') && value.calls.length <= 10_000 && value.calls.every((call: unknown) => isCall(call, 0, []));
}
