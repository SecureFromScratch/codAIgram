import type { ArchitecturalModule } from '../architecture/index';
import { parseClassDetails as parseVvClassDetails, type ClassDetailsT } from '@codaigram/shared/class-types';
import { parseDiagram, type Diagram, type ParseResultT } from '../model/index';

export declare abstract class ClassParserModule extends ArchitecturalModule {}

interface ParsedFieldT {
  arg: string;
  t: string;
}

interface ParsedOverloadT {
  args: ParsedFieldT[];
}

interface ParsedClassMemberT {
  name: string;
  overloads: ParsedOverloadT[];
}

function formatDelegateArguments(text: string): ParsedFieldT[] {
  if (!text.trim()) return [];
  const parts: string[] = [];
  let depth: number = 0;
  let start: number = 0;
  for (let index: number = 0; index < text.length; index += 1) {
    const character: string = text.charAt(index);
    if (character === '<' || character === '[' || character === '(' || character === '{') depth += 1;
    if (character === '>' || character === ']' || character === ')' || character === '}') depth -= 1;
    if (character === ',' && depth === 0) { parts.push(text.slice(start, index)); start = index + 1; }
  }
  parts.push(text.slice(start));
  const parsedArguments: ParsedFieldT[] = [];
  for (const part of parts) {
    const separator: number = part.indexOf(':');
    if (separator < 0) {
      parsedArguments.push({ arg: '', t: '' });
      continue;
    }
    parsedArguments.push({
      arg: part.slice(0, separator).trim(),
      t: part.slice(separator + 1).trim(),
    });
  }
  return parsedArguments;
}

function parseDelegateMethod(member: string): ParsedFieldT[] {
  // UNTRUST-ALLOW-NULLISH: RegExp.exec returns null when a line is not a delegate signature; this probe intentionally treats that absence as empty argument and return text for the parser fallback.
  const signature: RegExpMatchArray | null = member.match(/^@delegate\((.*)\)(?:\s*=>\s*(.+))?$/);
  const returnType: string = signature?.[2] ?? '';
  const parsedArguments: ParsedFieldT[] = formatDelegateArguments(signature?.[1] ?? '');
  if (!returnType) return parsedArguments;
  return [{ arg: '+RET', t: returnType }, ...parsedArguments];
}

function parseClassMember(member: string): ParsedClassMemberT {
  // UNTRUST-ALLOW-NULLISH: A missing call signature means this line may be a property; the parser deliberately probes both forms before retaining an invalid line as a property for later validation.
  const callSignature: RegExpMatchArray | null = member.match(/^(@delegate)?\((.*)\)(?:\s*=>\s*(.+))?$/);
  if (callSignature) {
    const returnType: string = callSignature[3] ?? '';
    const parsedArguments: ParsedFieldT[] = formatDelegateArguments(callSignature[2] ?? '');
    const args: ParsedFieldT[] = returnType ? [{ arg: '+RET', t: returnType }, ...parsedArguments] : parsedArguments;
    return { name: '', overloads: [{ args }] };
  }

  // UNTRUST-ALLOW-NULLISH: This regex is only a method parse probe; null means interpret the row as a property, and later validation rejects malformed content.
  const method: RegExpMatchArray | null = member.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\((.*)\)(?:\s*=>\s*(.+))?$/);
  if (method) {
    const returnType: string = method[3] ?? '';
    const parsedArguments: ParsedFieldT[] = formatDelegateArguments(method[2] ?? '');
    const args: ParsedFieldT[] = returnType ? [{ arg: '+RET', t: returnType }, ...parsedArguments] : parsedArguments;
    return { name: method[1] ?? '', overloads: [{ args }] };
  }

  // UNTRUST-ALLOW-NULLISH: This regex is a property parse probe; null falls back to invalid source content and schema validation rejects that content.
  const property: RegExpMatchArray | null = member.match(/^\s*([A-Za-z_][A-Za-z0-9_]*):\s*(.+)$/);
  const propertyType: string = property?.[2] ?? 'unknown';
  const propertyName: string = property?.[1] ?? member.trim();
  return {
    name: propertyName,
    overloads: [{ args: [{ arg: '+RO', t: propertyType }] }],
  };
}

export function parseClassDescription(classDesc: string): ClassDetailsT | Error {
    const parsed: ParseResultT = parseDiagram(classDesc);
    if (!parsed.ok) return new Error(parsed.message);
    const diagram: Diagram = parsed.diagram;
    if (diagram.classes?.length) return new Error('Parse one class definition at a time.');
    const isDelegate: boolean = diagram.state === 'delegate';
    let parsedMethods: ParsedClassMemberT[];
    if (isDelegate) {
      const overloads: ParsedFieldT[][] = [];
      for (const member of diagram.members) overloads.push(parseDelegateMethod(member));
      parsedMethods = [{ name: '', overloads: overloads.map((args: ParsedFieldT[]): ParsedOverloadT => ({ args })) }];
    } else {
      parsedMethods = diagram.members.map(parseClassMember);
    }
    const methods: ParsedClassMemberT[] = [];
    for (const member of parsedMethods) {
      const existing: ParsedClassMemberT | undefined = methods.find((candidate: ParsedClassMemberT) : boolean => candidate.name === member.name);
      if (existing) existing.overloads.push(...member.overloads);
      else methods.push(member);
    }
    const relations: { kind: string; name: string; target: string; many: boolean }[] = [];
    for (const relation of diagram.targets) {
      relations.push({
        kind: relation.kind,
        name: relation.name,
        target: relation.target,
        many: relation.multiplicity === 'many',
      });
    }
    const parsedClassDetails: unknown = {
      name: diagram.title,
      component: '',
      methods,
      relations,
      ...(isDelegate ? { state: 'delegate' } : methods.length === 0 && relations.length === 0 ? { state: 'partial' } : {}),
    };
    try {
      return parseVvClassDetails(parsedClassDetails, (error: Error): never => { throw error; });
    } catch (error) {
      const validationError: Error = error instanceof Error ? error : new Error(String(error));
      return new Error(`Parsed class is invalid: ${validationError.message}`);
    }
  }
