import type { ArchitecturalModule } from '../architecture/index';
import type { TestFlow, TestFlowCall, TestFlowNode } from '../bridge-protocol/index';
import { AssertionsPretifier } from '../assertions-pretifier/index';

export interface TestSequenceMessage {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly kind: 'call' | 'recursive' | 'return' | 'assertion' | 'resume';
  readonly participants?: readonly string[];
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
  const assertionPretifier: AssertionsPretifier = new AssertionsPretifier();
  flow.calls.forEach((call: TestFlowCall) => collectParticipants(call));

  function collectParticipants(node: TestFlowNode): void {
    if (node.calltype === 'prop') {
      if (typeof node.object === 'object') collectParticipants(node.object);
      return;
    }
    if (isAssertion(node)) return;
    participants.add(participantForCall(node));
    if (node.object && typeof node.object === 'object') collectParticipants(node.object);
    node.parameters.forEach((parameter: TestFlowCall['parameters'][number]) => {
      if (typeof parameter.value === 'object') collectParticipants(parameter.value);
    });
  }

  function isAssertion(call: TestFlowCall): boolean {
    // UNTRUST-ALLOW-NULLISH: The assertion recognizer uses null to represent the absence of a string receiver; flow nodes can also have object-valued receivers that must not be treated as strings.
    return assertionPretifier.isAssertion(typeof call.object === 'string' ? call.object : null, call.call);
  }

  function visitNode(node: TestFlowNode, caller: string, parentRoute: readonly string[]): void {
    if (node.calltype === 'prop') {
      if (typeof node.object === 'object') visitNode(node.object, caller, parentRoute);
      return;
    }
    visit(node, caller, parentRoute);
  }

  function visit(call: TestFlowCall, caller: string, parentRoute: readonly string[]): void {
    if (isAssertion(call)) {
      messages.push({
        from: '',
        to: '',
        label: assertionPretifier.pretify(call),
        kind: 'assertion',
      });
      return;
    }
    const currentRoute: readonly string[] = [...parentRoute, call.call];
    const routeKey: string = JSON.stringify(call.recursiveCall ?? currentRoute);
    const declaredParticipant: string = participantForCall(call);
    const recursiveTarget: string | undefined = routeParticipants.get(routeKey);
    const target: string = call.recursiveCall && recursiveTarget ? recursiveTarget : declaredParticipant;
    const callLabel: string = callExpression(call);
    messages.push({
      from: caller,
      to: target,
      label: callLabel,
      kind: call.recursiveCall ? 'recursive' : 'call',
    });
    if (!call.recursiveCall) {
      routeParticipants.set(JSON.stringify(currentRoute), target);
      if (call.object && typeof call.object === 'object') visitNode(call.object, target, currentRoute);
      call.parameters.forEach((parameter: TestFlowCall['parameters'][number]) => {
        if (typeof parameter.value === 'object') visitNode(parameter.value, target, currentRoute);
      });
    }
    messages.push({
      from: target,
      to: caller,
      label: call.assignedTo ?? call['return-type'],
      kind: 'return',
    });
  }

  let needsResumeLabels: boolean = false;
  for (const call of flow.calls) {
    if (isAssertion(call)) {
      visit(call, 'Test', []);
      needsResumeLabels = true;
      continue;
    }
    if (needsResumeLabels) {
      messages.push({
        from: '',
        to: '',
        label: '',
        kind: 'resume',
        participants: Array.from(participants),
      });
      needsResumeLabels = false;
    }
    visit(call, 'Test', []);
  }
  return { participants: Array.from(participants), messages };
}

function participantForCall(call: TestFlowCall): string {
  if (call.classOrInterface) return call.classOrInterface;
  if (!call.module) return call.call;
  if (call.module.startsWith('.') && call.module.includes('/')) {
    const fileName: string = call.module.split('/').at(-1) ?? call.module;
    return fileName.replace(/\.(?:[cm]?[jt]sx?)$/u, '');
  }
  return call.module;
}

function callExpression(call: TestFlowCall): string {
  const argumentsText: string = call.parameters.map((parameter: TestFlowCall['parameters'][number]): string =>
    typeof parameter.value === 'string' ? parameter.value : '...',
  ).join(', ');
  return `${call.call}(${argumentsText})`;
}

export declare abstract class TestFlowProjectionModule extends ArchitecturalModule {}
