import type { Result } from 'neverthrow';
import { TypeExpression, StringLiteral, GenerifiedCodingIdentifier, type ClassDetailsT, type ClassMemberT, type ClassRelationT, type CompositeTypeValueT } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { Model } from '../model-current/index';
import type { Diagram, Relation } from '../model/index';
import type { ArchitecturalModule } from '../architecture/index';
import { memberToDslLines, typeToDsl } from '../class-decompiler/index';
import type { ClassMemberChangesT, MemberChange } from '../class-inventory-api/index';

export declare abstract class ClassProjectionModule extends ArchitecturalModule {}
export type { ClassDetailsT } from '@codaigram/shared/class-types';

export function classDetailsToText(details: ClassDetailsT): string {
  return Model.decompile(details);
}

export function classDetailsToDiagram(details: ClassDetailsT, changes: readonly MemberChange[] = []): Diagram {
  const targets: Relation[] = details.relations.map(relationToDiagram);
  const deleted: ClassMemberT[] = [];
  changes.forEach((change: MemberChange) => {
    if (change.status === 'deleted' && change.member) deleted.push(change.member);
  });
  const members: string[] = details.methods.flatMap((member: ClassMemberT) : string | readonly string[] => memberToDslLines(member, details.state === 'delegate'));
  deleted.forEach((member: ClassMemberT) => members.push(...memberToDslLines(member)));
  const memberStatuses: ('normal' | 'changed' | 'deleted')[] = [
    ...details.methods.flatMap((member: ClassMemberT) : "normal" | "changed" | readonly ("normal" | "changed")[] => memberToDslLines(member).map(() : "normal" | "changed" => changes.some((change) : unknown => change.status === 'changed' && change.name === identifierText(member.name)) ? 'changed' as const : 'normal' as const)),
    ...deleted.flatMap((member) : "deleted" | readonly "deleted"[] => memberToDslLines(member).map(() : "deleted" => 'deleted' as const)),
  ];
  const result: Diagram = { title: details.name.exposeUnchecked(), members, targets };
  if (details.extends) result.extends = details.extends.exposeUnchecked();
  if (changes.length > 0) result.memberStatuses = memberStatuses;
  if (details.state) result.state = details.state;
  if (details.state === 'union' && details.aliasType !== undefined) result.unionPanels = unionPanels(details.aliasType);
  return result;
}

function relationToDiagram(relation: ClassRelationT): Relation {
  return {
    kind: relation.kind,
    name: identifierText(relation.name),
    target: relation.target.exposeUnchecked(),
    multiplicity: relation.many ? 'many' : 'one'
  };
}

export function classDetailsToDiagramSet(details: readonly ClassDetailsT[], changes: ClassMemberChangesT = new Map()): Diagram | undefined {
  const graphDetails: ClassDetailsT[] = details.filter((item: ClassDetailsT) : unknown => item.state !== 'alias');
  const first: ClassDetailsT | undefined = graphDetails.at(0);
  // UNTRUST-ALLOW-NULLISH: An empty class inventory has no diagram to project, and the existing caller explicitly handles the absence before opening the editor.
  if (!first) return undefined;
  // UNTRUST-ALLOW-NULLISH: A class without a latest member delta has no highlights, so the optional map lookup intentionally uses the converter's empty-list default.
  const initial: Diagram = classDetailsToDiagram(first, changes.get(first.name.exposeUnchecked()));
  const remaining: Diagram[] = graphDetails.slice(1).map((item: ClassDetailsT) : Diagram => classDetailsToDiagram(item, changes.get(item.name.exposeUnchecked())));
  if (remaining.length === 0) return initial;
  const result: Diagram = {
    title: initial.title,
    members: initial.members,
    targets: initial.targets,
    classes: remaining,
  };
  if (initial.extends) result.extends = initial.extends;
  if (initial.state) result.state = initial.state;
  if (initial.unionPanels) result.unionPanels = initial.unionPanels;
  return result;
}

function unionPanels(type: CompositeTypeValueT): { type: string; aliasExpansion?: string }[] {
  let alternatives: string[];
  if (Array.isArray(type)) alternatives = type.map((value: StringLiteral) : string => `'${value.exposeUnchecked()}'`);
  else if (type instanceof TypeExpression) alternatives = splitUnion(type.exposeUnchecked());
  else alternatives = [];
  return alternatives.map(toUnionPanel);
}

function identifierText(value: CodingIdentifier | GenerifiedCodingIdentifier | string): string { return value instanceof CodingIdentifier || value instanceof GenerifiedCodingIdentifier ? value.exposeUnchecked() : value; }

function toUnionPanel(alternative: string): { type: string; aliasExpansion?: string } {
  const result: { type: string; aliasExpansion?: string } = { type: alternative };
  const alias: Result<ClassDetailsT, Error> = Model.current.tryGetModel(alternative);
  if (alias.isOk() && alias.value.state === 'alias' && alias.value.aliasType !== undefined) result.aliasExpansion = `  (\u{1F3AD}${typeToDsl(alias.value.aliasType)})`;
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




