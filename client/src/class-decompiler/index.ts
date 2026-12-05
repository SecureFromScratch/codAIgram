import type { ArchitecturalModule } from '../architecture/index';
import type { ArgsListT, ClassDetails, ClassMember, CompositeTypeT, FieldType } from '@codaigram/shared/class-types';

export declare abstract class ClassDecompilerModule extends ArchitecturalModule {}

export function decompileClass(model: ClassDetails): string {
    const members: string[] = model.methods.flatMap((member: ClassMember) : string | readonly string[] => memberToDslLines(member, model.state === 'delegate'));
    const relations: string[] = model.relations.map((relation: ClassDetails['relations'][number]) : string => `${relation.kind} ${relation.name}: ${relation.target}${relation.many ? '[]' : ''}`);
    return [model.name, ...members, ...relations].join('\n');
  }

export function memberToDslLines(member: ClassMember, isDelegate: boolean = false): readonly string[] {
    const lines: string[] = [];
    for (const overload of member.overloads) {
      const marker: FieldType | undefined = overload.at(0);
      if (marker?.arg === '+RO' || marker?.arg === '+RW' || marker?.arg === '+GET' || marker?.arg === '+SET' || marker?.arg === '+PROP') {
        lines.push(`  ${member.name}: ${typeToDsl(marker.t)}`);
        continue;
      }
      // UNTRUST-ALLOW-NULLISH: Most overloads have no return marker; this optional marker preserves the distinction between a void-style overload and one with an explicit return type.
      const returnType: FieldType | undefined = marker?.arg === '+RET' ? marker : undefined;
      const parameters: ArgsListT = returnType ? overload.slice(1) : overload;
      let callableName: string = '';
      if (member.name) callableName = member.name;
      else if (isDelegate) callableName = '@delegate';
      const callable: string = `  ${callableName}(${parameters.map((argument: FieldType) : string => `${argument.arg}: ${typeToDsl(argument.t)}`).join(', ')})`;
      lines.push(returnType ? `${callable} => ${typeToDsl(returnType.t)}` : callable);
    }
    return lines;
  }

export function typeToDsl(type: CompositeTypeT): string {
    if (typeof type === 'string') return type;
    if (Array.isArray(type)) return type.map((value: string) : string => `'${value}'`).join(' | ');
    return `{ ${Array.from(type.entries(), ([name, value]: [string, CompositeTypeT]) : string => `${name}: ${typeToDsl(value)}`).join(', ')} }`;
  }
