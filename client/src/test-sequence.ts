import type { TestFlow, TestFlowCall } from '@codaigram/bridge-protocol/test-flow';

export interface TestSequenceMessage {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly kind: 'call' | 'recursive' | 'return';
}
export type TestSequenceMessageT = TestSequenceMessage;

export interface TestSequenceDiagram {
  readonly participants: readonly string[];
  readonly messages: readonly TestSequenceMessageT[];
}
export type TestSequenceDiagramT = TestSequenceDiagram;

export function buildSequenceDiagram(flow: TestFlow): TestSequenceDiagramT {
  const participants: Set<string> = new Set<string>(['Test']);
  const messages: TestSequenceMessageT[] = [];
  const routeParticipants: Map<string, string> = new Map<string, string>();
  function visit(call: TestFlowCall, caller: string, parentRoute: readonly string[]): void {
    const currentRoute: readonly string[] = [...parentRoute, call.call];
    // UNTRUST-ALLOW-NULLISH: Ordinary calls have no recursive route, so their own route is used as the lookup key; recursive calls use the explicit route recorded by the scanner.
    const routeKey: string = JSON.stringify(call.recursiveCall ?? currentRoute);
    const declaredParticipant: string = participantForCall(call);
    // UNTRUST-ALLOW-NULLISH: Recursive calls may reference a previously visited route; if its target is unavailable, use the call's declared participant so every message still has a destination.
    const recursiveTarget: string | undefined = routeParticipants.get(routeKey);
    const target: string = call.recursiveCall && recursiveTarget ? recursiveTarget : declaredParticipant;
    const objectName: string = objectNameForCall(call);
    participants.add(caller);
    participants.add(target);
    messages.push({
      from: caller,
      to: target,
      label: objectName ? `${objectName}.${call.call}` : call.call,
      kind: call.recursiveCall ? 'recursive' : 'call',
    });
    if (!call.recursiveCall) {
      routeParticipants.set(JSON.stringify(currentRoute), target);
      if (isFlowCall(call.object)) visit(call.object, target, currentRoute);
      call.parameters.forEach((parameter: TestFlowCall['parameters'][number]) => {
        if (Array.isArray(parameter.value)) parameter.value.forEach((nestedCall: TestFlowCall) => visit(nestedCall, target, currentRoute));
        else if (isFlowCall(parameter.value)) visit(parameter.value, target, currentRoute);
      });
    }
    messages.push({
      from: target,
      to: caller,
      label: call['return-type'],
      kind: 'return',
    });
  }
  flow.calls.forEach((call: TestFlowCall) => visit(call, 'Test', []));
  return { participants: Array.from(participants), messages };
}

function participantForCall(call: TestFlowCall): string {
  if (call.classOrInterface) return call.classOrInterface;
  if (call.module) return call.module;
  return call.call;
}

function objectNameForCall(call: TestFlowCall): string {
  if (typeof call.object === 'string') return call.object;
  if (!isFlowCall(call.object)) return '';
  const nestedObject: string = typeof call.object.object === 'string' && call.object.object.length > 0 ? `${call.object.object}.` : '';
  return `${nestedObject}${call.object.call}`;
}

function isFlowCall(value: unknown): value is TestFlowCall {
  return typeof value === 'object' && value !== null && 'call' in value && typeof value.call === 'string';
}
