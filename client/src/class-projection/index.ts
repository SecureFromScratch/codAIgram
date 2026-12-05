import type { Result } from 'neverthrow';
import { type ClassDetails, type ClassMember, type CompositeTypeT } from '@codaigram/shared/class-types';
import { Model } from '../model-current/index';
import type { Diagram, Relation } from '../model/index';
import type { ArchitecturalModule } from '../architecture/index';
import { memberToDslLines, typeToDsl } from '../class-decompiler/index';
import type { ClassMemberChangesT, MemberChangeT } from '../class-inventory-api/index';

export declare abstract class ClassProjectionModule extends ArchitecturalModule {}
export type { ClassDetails } from '@codaigram/shared/class-types';

export function classDetailsToText(details: ClassDetails): string {
  return Model.decompile(details);
}

export function classDetailsToDiagram(details: ClassDetails, changes: readonly MemberChangeT[] = []): Diagram {
  const targets: Relation[] = details.relations.map(relationToDiagram);
  const deleted: ClassMember[] = [];
  changes.forEach((change: MemberChangeT) => {
    if (change.status === 'deleted' && change.member) deleted.push(change.member);
  });
  const members: string[] = details.methods.flatMap((member: ClassMember) : string | readonly string[] => memberToDslLines(member, details.state === 'delegate'));
  deleted.forEach((member: ClassMember) => members.push(...memberToDslLines(member)));
  const memberStatuses: ('normal' | 'changed' | 'deleted')[] = [
    ...details.methods.flatMap((member) : "normal" | "changed" | readonly ("normal" | "changed")[] => memberToDslLines(member).map(() : "normal" | "changed" => changes.some((change) : unknown => change.status === 'changed' && change.name === member.name) ? 'changed' as const : 'normal' as const)),
    ...deleted.flatMap((member) : "deleted" | readonly "deleted"[] => memberToDslLines(member).map(() : "deleted" => 'deleted' as const)),
  ];
  const result: Diagram = { title: details.name, members, targets };
  if (changes.length > 0) result.memberStatuses = memberStatuses;
  if (details.state) result.state = details.state;
  if (details.state === 'union' && details.aliasType !== undefined) result.unionPanels = unionPanels(details.aliasType);
  return result;
}

function relationToDiagram(relation: ClassDetails['relations'][number]): Relation {
  return {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    multiplicity: relation.many ? 'many' : 'one'
  };
}

export function classDetailsToDiagramSet(details: readonly ClassDetails[], changes: ClassMemberChangesT = new Map()): Diagram | undefined {
  const graphDetails: ClassDetails[] = details.filter((item: ClassDetails) : unknown => item.state !== 'alias');
  const first: ClassDetails | undefined = graphDetails.at(0);
  // UNTRUST-ALLOW-NULLISH: An empty class inventory has no diagram to project, and the existing caller explicitly handles the absence before opening the editor.
  if (!first) return undefined;
  // UNTRUST-ALLOW-NULLISH: A class without a latest member delta has no highlights, so the optional map lookup intentionally uses the converter's empty-list default.
  const initial: Diagram = classDetailsToDiagram(first, changes.get(first.name));
  const remaining: Diagram[] = graphDetails.slice(1).map((item: ClassDetails) : Diagram => classDetailsToDiagram(item, changes.get(item.name)));
  if (remaining.length === 0) return initial;
  const result: Diagram = {
    title: initial.title,
    members: initial.members,
    targets: initial.targets,
    classes: remaining,
  };
  if (initial.state) result.state = initial.state;
  if (initial.unionPanels) result.unionPanels = initial.unionPanels;
  return result;
}

function unionPanels(type: CompositeTypeT): { type: string; aliasExpansion?: string }[] {
  let alternatives: string[];
  if (Array.isArray(type)) alternatives = type.map((value: string) : string => `'${value}'`);
  else if (typeof type === 'string') alternatives = splitUnion(type);
  else alternatives = [];
  return alternatives.map(toUnionPanel);
}

function toUnionPanel(alternative: string): { type: string; aliasExpansion?: string } {
  const result: { type: string; aliasExpansion?: string } = { type: alternative };
  const alias: Result<ClassDetails, Error> = Model.current.tryGetModel(alternative);
  if (alias.isOk() && alias.value.state === 'alias' && alias.value.aliasType !== undefined) result.aliasExpansion = `         (\u{1F3AD}${typeToDsl(alias.value.aliasType)})`;
  return result;
}

function splitUnion(value: string): string[] {
  const alternatives: string[] = [];
  let start: number = 0;
  let genericDepth: number = 0;
  let parenDepth: number = 0;
  let bracketDepth: number = 0;
  let braceDepth: number = 0;
  for (let index: number = 0; index < value.length; index += 1) {
    const character: string = value.charAt(index);
    if (character === '<') genericDepth += 1;
    else if (character === '>' && value.charAt(index - 1) !== '=') genericDepth = Math.max(0, genericDepth - 1);
    else if (character === '(') parenDepth += 1;
    else if (character === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (character === '[') bracketDepth += 1;
    else if (character === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (character === '{') braceDepth += 1;
    else if (character === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (character === '|' && genericDepth === 0 && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      alternatives.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  alternatives.push(value.slice(start).trim());
  return alternatives.filter((item: string) : unknown => item.length > 0);
}




