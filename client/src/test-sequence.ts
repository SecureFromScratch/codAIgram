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
    const routeKey: string = JSON.stringify(call.recursiveCall ?? currentRoute);
    const declaredParticipant: string = call.classOrInterface ?? call.module ?? call.call;
    const target: string = call.recursiveCall ? routeParticipants.get(routeKey) ?? declaredParticipant : declaredParticipant;
    participants.add(caller);
    participants.add(target);
    messages.push({
      from: caller,
      to: target,
      label: call.object ? `${call.object}.${call.call}` : call.call,
      kind: call.recursiveCall ? 'recursive' : 'call',
    });
    if (!call.recursiveCall) {
      routeParticipants.set(JSON.stringify(currentRoute), target);
      (call.subcalls ?? []).forEach((subcall: TestFlowCall) => visit(subcall, target, currentRoute));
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
