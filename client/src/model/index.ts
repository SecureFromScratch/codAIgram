import type { ArchitecturalModule } from '../architecture/index';
import { formatMember } from '../signatures/index';

export const INITIAL_TEXT: string = `ClassDiagram
  addClass(name: string, publicMethods: string[])
  addPartialClass(name: string)
  connectClasses(from: string, to: string, connectionType: ConnectionType, arity: integer)
  recalcLayout()
OWNS classes: Class[]`;

export type RelationKindT = 'OWNS' | 'REF' | 'UNK';
export interface Relation {
  kind: RelationKindT;
  name: string;
  target: string;
  multiplicity: 'one' | 'many';
}
export interface Diagram {
  title: string;
  members: string[];
  extends?: string;
  state?: 'partial' | 'deleted' | 'delegate' | 'union' | 'alias' | 'module';
  memberStatuses?: ('normal' | 'changed' | 'deleted')[];
  unionPanels?: { type: string; aliasExpansion?: string }[];
  targets: Relation[];
  classes?: Diagram[];
}
export type ParseResultT = { ok: true; diagram: Diagram } | {
  ok: false;
  message: string;
  diagram?: Diagram;
  partialRetention?: 'retain' | 'discard' };

const RELATION_KINDS: ReadonlySet<string> = new Set<string>(['OWNS', 'REF', 'UNK']);
type PartialRetentionT = 'retain' | 'discard';

function hasValidGenericBrackets(type: string): boolean {
  let depth: number = 0;
  for (let index: number = 0; index < type.length; index++) {
    const character: string = type.charAt(index);
    if (character === '<') {
      const previous: string = type.charAt(index - 1);
      const next: string = type.charAt(index + 1);
      if (!/[A-Za-z0-9_>\]]/.test(previous) || !/[A-Za-z_'"(]/.test(next)) return false;
      depth++;
    } else if (character === '>') {
      const previous: string = type.charAt(index - 1);
      if (previous === '=') continue;
      if (depth === 0 || !/[A-Za-z0-9_>'"\]]/.test(previous)) return false;
      depth--;
    }
  }
  return depth === 0;
}

/** A deliberately small first grammar for class members and class relationships. */
export function parseDiagram(text: string): ParseResultT {
  const lines: string[] = text.split(/\r?\n/);
  const blocks: string[][] = [[]];
  let hasContent: boolean = false;
  let blank: boolean = false;
  let depth: number = 0;
  for (let index: number = 0; index < lines.length; index++) {
    const line: string = lines.at(index) ?? '';
    const trimmed: string = line.trim();
    if (!trimmed) { if (hasContent && depth === 0) blank = true; (blocks.at(-1) ?? []).push(line); continue; }
    if (hasContent && depth === 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed) && !/^\s/.test(line)) {
      if (!blank) return {
        ok: false,
        message: 'Separate classes with a blank line.' };
      blocks.push([]);
    }
    (blocks.at(-1) ?? []).push(line);
    hasContent = true;
    blank = false;
    depth = Math.max(0, depth + (trimmed.match(/\(/g) ?? []).length - (trimmed.match(/\)/g) ?? []).length);
  }
  const classes: Diagram[] = [];
  let failure: ParseResultT | undefined;
  for (let index: number = 0; index < blocks.length; index++) {
    const block: string[] = blocks.at(index) ?? [];
    const parsed: ParseResultT = parseClass(block.join('\n'));
    if (!parsed.ok && !parsed.diagram) return parsed;
    if (!parsed.ok) failure = parsed;
    const diagram: Diagram | undefined = parsed.diagram;
    if (!diagram) return { ok: false, message: 'Start with a class name.' };
    if (classes.some((item: Diagram) : unknown => item.title === diagram.title)) return {
      ok: false,
      message: `Duplicate class name: ${diagram.title}.` };
    classes.push(diagram);
  }
  const first: Diagram | undefined = classes.at(0);
  if (!first) return { ok: false, message: 'Start with a class name.' };
  const diagram: Diagram = first;
  if (classes.length > 1) {
    diagram.classes = classes.slice(1);
    if (first.state) diagram.state = first.state;
  }
  return failure && !failure.ok ? {
    ok: false,
    message: failure.message,
    diagram,
    partialRetention: failure.partialRetention ?? 'discard' } : { ok: true, diagram };
}

function parseClass(text: string): ParseResultT {
  const lines: string[] = text.split(/\r?\n/).filter((line: string) : unknown => line.trim().length > 0);
  const title: string = (lines.at(0) ?? '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(title)) return { ok: false, message: 'Start with a class name.' };
  const members: string[] = [];
  const targets: Relation[] = [];
  let relationError: string = '';
  let partialRetention: PartialRetentionT = 'discard';
  let relationshipsStarted: boolean = false;
  for (let index: number = 1; index < lines.length; index++) {
    const rawLine: string = lines.at(index) ?? '';
    const line: string = rawLine.trim();
    // UNTRUST-ALLOW-NULLISH: A relation prefix is optional because ordinary member declarations share this parser path; an absent match safely becomes an empty keyword below.
    const relationMatch: RegExpMatchArray | null = line.match(/^([A-Z]+)\b/);
    const relationKind: string = relationMatch?.at(1) ?? '';
    if (RELATION_KINDS.has(relationKind)) {
      relationshipsStarted = true;
      const named: RegExpMatchArray | string[] = line.match(/^(OWNS|REF|UNK)\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z_][A-Za-z0-9_]*)?\s*(\[\s*\])?\s*$/) ?? [];
      const unnamed: RegExpMatchArray | string[] = line.match(/^(OWNS|REF|UNK)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(\[\s*\])?\s*$/) ?? [];
      if (named[1]) {
        const target: string = named[3] ?? '';
        if (!target) relationError = 'Enter the related class type.';
        targets.push({
          kind: named[1] as RelationKindT,
          name: named[2] ?? '',
          target: target || '?',
          multiplicity: named[4] ? 'many' : 'one' });
      } else if (unnamed[1]) targets.push({
        kind: unnamed[1] as RelationKindT,
        name: '',
        target: unnamed[2] ?? '',
        multiplicity: unnamed[3] ? 'many' : 'one' });
      else return {
        ok: false,
        message: 'Expected OWNS, REF, or UNK relationship.' };
    } else if (/^(?:@delegate)?\(.*\)(?:\s*=>\s*\S.*)?$/.test(line)) {
      if (relationshipsStarted) return {
        ok: false,
        message: 'Properties and methods must precede relationships.' };
      if (!/^ {2}/.test(rawLine)) return { ok: false, message: 'Indent methods exactly two spaces.' };
      const signatureSeparator: number = line.lastIndexOf(') => ');
      const delegatePrefix: boolean = line.startsWith('@delegate(');
      const argumentStart: number = delegatePrefix ? '@delegate('.length : 1;
      const argumentText: string = signatureSeparator >= 0 ? line.slice(argumentStart, signatureSeparator) : line.slice(argumentStart, -1);
      const returnType: string = signatureSeparator >= 0 ? line.slice(signatureSeparator + 5) : '';
      if (returnType && !hasValidGenericBrackets(returnType) || !('parameters' in formatMember(`delegate(${argumentText})`))) return {
        ok: false,
        message: 'Expected a valid delegate signature.' };
      let callable: string = `(${argumentText})`;
      if (delegatePrefix) callable = `@delegate(${argumentText})`;
      if (returnType) callable += ` => ${returnType}`;
      members.push(callable);
    } else if (/^[A-Za-z_][A-Za-z0-9_]*\s*\(/.test(line)) {
      if (relationshipsStarted) return {
        ok: false,
        message: 'Properties and methods must precede relationships.' };
      if (!/^ {2}[^\s]/.test(rawLine)) return { ok: false, message: 'Indent methods exactly two spaces.' };
      let method: string = line;
      let depth: number = (line.match(/\(/g) ?? []).length - (line.match(/\)/g) ?? []).length;
      while (depth > 0 && index + 1 < lines.length) {
        index++;
        const continuation: string = lines.at(index) ?? '';
        if (!/^ {4}/.test(continuation)) return {
          ok: false,
          message: 'Indent method continuation lines at least four spaces.' };
        const part: string = continuation.trim();
        method += ` ${part}`;
        depth += (part.match(/\(/g) ?? []).length - (part.match(/\)/g) ?? []).length;
      }
      if (depth !== 0) return { ok: false, message: 'Complete the method signature.' };
      const methodReturnSeparator: number = method.lastIndexOf(') => ');
      const methodParameters: string = methodReturnSeparator >= 0 ? method.slice(0, methodReturnSeparator + 1) : method;
      const methodReturnType: string = methodReturnSeparator >= 0 ? method.slice(methodReturnSeparator + 5) : '';
      if (methodReturnType && !hasValidGenericBrackets(methodReturnType) || !('parameters' in formatMember(methodParameters))) return {
        ok: false,
        message: 'Expected method parameters as name: type.' };
      members.push(method);
    } else if (/^ {2}\S/.test(rawLine) && /^[A-Za-z_][A-Za-z0-9_]*\s*:\s*\S/.test(line)) {
      if (relationshipsStarted) return {
        ok: false,
        message: 'Properties and methods must precede relationships.' };
      const propertyType: string = line.slice(line.indexOf(':') + 1).trim();
      if (!hasValidGenericBrackets(propertyType)) return {
        ok: false,
        message: 'Generic type brackets must be complete and follow a type name.' };
      members.push(line);
    } else if (/^[A-Za-z_][A-Za-z0-9_]*(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*:/.test(line) && !/^\s/.test(rawLine)) {
      relationError = 'Expected OWNS, REF, or UNK before the relationship declaration.';
      partialRetention = 'retain';
    } else return {
      ok: false,
      message: 'Expected an indented method or a class relationship.' };
  }
  if (relationError) return {
    ok: false,
    message: relationError,
    diagram: { title, members, targets },
    partialRetention };
  const isDelegate: boolean = members.length > 0 && members.every((member: string) : unknown => member.startsWith('@delegate('));
  const diagram: Diagram = { title, members, targets };
  if (isDelegate) diagram.state = 'delegate';
  return { ok: true, diagram };
}

export declare abstract class DslParserModule extends ArchitecturalModule {}
