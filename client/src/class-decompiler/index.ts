import type { ArchitecturalModule } from '../architecture/index';
import type { ClassDetailsT, ClassMemberArgumentT, ClassMemberT, ClassRelationT, CompositeTypeValueT } from '@codaigram/shared/class-types';
import { GenerifiedCodingIdentifier, TypeExpression, StringLiteral } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { JsonMap } from '@untrust/vv/zod';

export declare abstract class ClassDecompilerModule extends ArchitecturalModule {}

export function decompileClass(model: ClassDetailsT): string {
    const members: string[] = model.methods.flatMap((member: ClassMemberT) : string | readonly string[] => memberToDslLines(member, model.state === 'delegate'));
    const relations: string[] = model.relations.map((relation: ClassRelationT) : string => `${relation.kind} ${identifierText(relation.name)}: ${relation.target.exposeUnchecked()}${relation.many ? '[]' : ''}`);
    return [model.name.exposeUnchecked(), ...members, ...relations].join('\n');
  }

export function memberToDslLines(member: ClassMemberT, isDelegate: boolean = false): readonly string[] {
    const lines: string[] = [];
    for (const overload of member.overloads) {
      const args: readonly ClassMemberArgumentT[] = overload.args;
      const marker: ClassMemberArgumentT | '' = args[0] || '';
      if (marker && (marker.arg === '+RO' || marker.arg === '+RW' || marker.arg === '+GET' || marker.arg === '+SET' || marker.arg === '+PROP')) {
        lines.push(`  ${identifierText(member.name)}: ${typeToDsl(marker.t)}`);
        continue;
      }
      const returnType: ClassMemberArgumentT | '' = marker && marker.arg === '+RET' ? marker : '';
      const parameters: ClassMemberArgumentT[] = [];
      for (const [index, argument] of args.entries()) {
        if (!returnType || index > 0) parameters.push(argument);
      }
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

function identifierText(value: CodingIdentifier | GenerifiedCodingIdentifier | string): string { return value instanceof CodingIdentifier || value instanceof GenerifiedCodingIdentifier ? value.exposeUnchecked() : value; }
