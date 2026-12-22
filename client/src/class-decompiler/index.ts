import type { ArchitecturalModule } from '../architecture/index';
import type { ClassDetailsT, ClassMemberT, CompositeTypeValueT } from '@codaigram/shared/class-types';
import { TypeExpression, StringLiteral } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { JsonMap } from '@untrust/vv/zod';

export declare abstract class ClassDecompilerModule extends ArchitecturalModule {}

export function decompileClass(model: ClassDetailsT): string {
    const members: string[] = model.methods.flatMap((member: ClassMemberT) : string | readonly string[] => memberToDslLines(member, model.state === 'delegate'));
    const relations: string[] = model.relations.map((relation: ClassDetailsT['relations'][number]) : string => `${relation.kind} ${identifierText(relation.name)}: ${relation.target.exposeUnchecked()}${relation.many ? '[]' : ''}`);
    return [model.name.exposeUnchecked(), ...members, ...relations].join('\n');
  }

export function memberToDslLines(member: ClassMemberT, isDelegate: boolean = false): readonly string[] {
    const lines: string[] = [];
    for (const overload of member.overloads) {
      const args = overload.args;
      const marker = args.at(0);
      if (marker?.arg === '+RO' || marker?.arg === '+RW' || marker?.arg === '+GET' || marker?.arg === '+SET' || marker?.arg === '+PROP') {
        lines.push(`  ${identifierText(member.name)}: ${typeToDsl(marker.t)}`);
        continue;
      }
      // UNTRUST-ALLOW-NULLISH: Most overloads have no return marker; this optional marker preserves the distinction between a void-style overload and one with an explicit return type.
      const returnType = marker?.arg === '+RET' ? marker : undefined;
      const parameters = returnType ? args.slice(1) : args;
      let callableName: string = '';
      if (member.name) callableName = identifierText(member.name);
      else if (isDelegate) callableName = '@delegate';
      const callable: string = `  ${callableName}(${parameters.map((argument) : string => `${identifierText(argument.arg)}: ${typeToDsl(argument.t)}`).join(', ')})`;
      lines.push(returnType ? `${callable} => ${typeToDsl(returnType.t)}` : callable);
    }
    return lines;
  }

export function typeToDsl(type: CompositeTypeValueT): string {
    if (type instanceof TypeExpression) return type.exposeUnchecked();
    if (Array.isArray(type)) return type.map((value: StringLiteral) : string => `'${value.exposeUnchecked()}'`).join(' | ');
    return `{ ${Array.from((type as JsonMap<CodingIdentifier, CompositeTypeValueT>).entries(), ([name, value]: readonly [CodingIdentifier, CompositeTypeValueT]) : string => `${name.exposeUnchecked()}: ${typeToDsl(value)}`).join(', ')} }`;
  }

function identifierText(value: CodingIdentifier | string): string { return value instanceof CodingIdentifier ? value.exposeUnchecked() : value; }
