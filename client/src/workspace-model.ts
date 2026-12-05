import { isClassDetails, parseClassDetails, type ArgsListT, type ClassDetails, type ClassMember, type CompositeTypeT, type FieldType } from '@codaigram/shared/class-types';
import { err, ok, type Result } from 'neverthrow';
import { parseDiagram, type Diagram, type ParseResultT } from './model';

export interface ModelChange {
  classId: string;
  attribute: keyof ClassDetails | 'removed';
  before: unknown;
  after: unknown;
}
export type ModelChangeT = ModelChange;

interface ModelListener {
  classes: ReadonlySet<string>;
  callback: (change: ModelChangeT) => void;
}
type ModelListenerT = ModelListener;

type InitializationStateT = 'uninitialized' | 'initialized';

function formatDelegateArguments(text: string): ArgsListT {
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
  const parsedArguments: ArgsListT = [];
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

function parseDelegateMethod(member: string): FieldType[] {
  // UNTRUST-ALLOW-NULLISH: RegExp.exec returns null when a line is not a delegate signature; this probe intentionally treats that absence as empty argument and return text for the parser fallback.
  const signature: RegExpMatchArray | null = member.match(/^@delegate\((.*)\)(?:\s*=>\s*(.+))?$/);
  const returnType: string = signature?.[2] ?? '';
  const parsedArguments: ArgsListT = formatDelegateArguments(signature?.[1] ?? '');
  if (!returnType) return parsedArguments;
  return [{ arg: '+RET', t: returnType }, ...parsedArguments];
}

function parseClassMember(member: string): ClassMember {
  // UNTRUST-ALLOW-NULLISH: A missing call signature means this line may be a property; the parser deliberately probes both forms before retaining an invalid line as a property for later validation.
  const callSignature: RegExpMatchArray | null = member.match(/^(@delegate)?\((.*)\)(?:\s*=>\s*(.+))?$/);
  if (callSignature) {
    const returnType: string = callSignature[3] ?? '';
    const parsedArguments: ArgsListT = formatDelegateArguments(callSignature[2] ?? '');
    const overload: FieldType[] = returnType ? [{ arg: '+RET', t: returnType }, ...parsedArguments] : parsedArguments;
    return { name: '', overloads: [overload] };
  }

  // UNTRUST-ALLOW-NULLISH: This regex is only a method parse probe; null means interpret the row as a property, and later validation rejects malformed content.
  const method: RegExpMatchArray | null = member.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\((.*)\)(?:\s*=>\s*(.+))?$/);
  if (method) {
    const returnType: string = method[3] ?? '';
    const parsedArguments: ArgsListT = formatDelegateArguments(method[2] ?? '');
    const overload: FieldType[] = returnType ? [{ arg: '+RET', t: returnType }, ...parsedArguments] : parsedArguments;
    return { name: method[1] ?? '', overloads: [overload] };
  }

  // UNTRUST-ALLOW-NULLISH: This regex is a property parse probe; null falls back to invalid source content and schema validation rejects that content.
  const property: RegExpMatchArray | null = member.match(/^\s*([A-Za-z_][A-Za-z0-9_]*):\s*(.+)$/);
  const propertyType: string = property?.[2] ?? 'unknown';
  const propertyName: string = property?.[1] ?? member.trim();
  return {
    name: propertyName,
    overloads: [
      [{ arg: '+RO', t: propertyType }],
    ],
  };
}

function sameValue(left: unknown, right: unknown): boolean {
  // UNTRUST-ALLOW-NULLISH: An omitted optional field is represented internally as undefined; compare that absence explicitly before JSON serialization loses it.
  if (left === undefined || right === undefined) return left === right;
  return JSON.stringify(left) === JSON.stringify(right);
}

function attributesOf(details: ClassDetails): ReadonlyMap<keyof ClassDetails, unknown> {
  return new Map(Object.entries(details) as [keyof ClassDetails, unknown][]);
}

function throwInvalidClassDetails(error: Error): never {
  // UNTRUST-ALLOW-UNLOGGED-THROW: This pure model API returns validation errors to its caller; logging belongs at the application boundary where the error is handled.
  throw error;
}

export class ClassWorkspaceModel {
  readonly #classes: Map<string, ClassDetails> = new Map();
  readonly #changes: Map<string, Map<keyof ClassDetails, unknown[]>> = new Map();
  readonly #listeners: Set<ModelListenerT> = new Set();
  #initializationState: InitializationStateT = 'uninitialized';

  get current(): ReadonlyMap<string, ClassDetails> { return this.#classes; }
  get changes(): ReadonlyMap<string, ReadonlyMap<keyof ClassDetails, readonly unknown[]>> { return this.#changes; }

  getClassNames(): readonly string[] {
    return Array.from(this.#classes.keys());
  }

  getClassChain(rootName: string): readonly ClassDetails[] {
    const visited: Set<string> = new Set<string>();
    const ordered: ClassDetails[] = [];
    const classNames: readonly string[] = this.getClassNames();
    const visit = (className: string): void => {
      if (visited.has(className)) return;
      const result: Result<ClassDetails, Error> = this.tryGetModel(className);
      if (!result.isOk() || result.value.state === 'deleted') return;
      visited.add(className);
      ordered.push(result.value);
      const neighbors: Set<string> = new Set<string>(result.value.relations.map((relation) : string => relation.target));
      classNames.forEach((candidateName: string) => {
        const candidate: Result<ClassDetails, Error> = this.tryGetModel(candidateName);
        if (candidate.isOk() && candidate.value.relations.some((relation) : unknown => relation.target === className)) neighbors.add(candidateName);
      });
      neighbors.forEach(visit);
    };
    visit(rootName);
    return ordered;
  }

  tryGetModel(className: string): Result<ClassDetails, Error> {
    const details: ClassDetails | undefined = this.#classes.get(className);
    if (!details) return err(new Error('Class model not found.'));
    return ok(details);
  }

  initClasses(classes: readonly ClassDetails[]): void {
    if (this.#initializationState === 'uninitialized' && this.#classes.size === 0 && classes.length > 0) {
      classes.forEach((candidate: ClassDetails) => {
        const details: ClassDetails = parseClassDetails(candidate, throwInvalidClassDetails);
        this.#classes.set(details.name, details);
      });
      this.#initializationState = 'initialized';
      return;
    }
    this.#initializationState = 'initialized';
    const previous: Set<string> = new Set(this.#classes.keys());
    classes.forEach((item: ClassDetails) => {
      const classId: string = item.name;
      previous.delete(classId);
      this.updateClasses([item]);
    });
    previous.forEach((classId: string) => {
      const before: ClassDetails | undefined = this.#classes.get(classId);
      this.#classes.delete(classId);
      this.#changes.delete(classId);
      // UNTRUST-ALLOW-NULLISH: Removed classes have no current value after deletion, and subscribers need that absence to distinguish removal from an empty class snapshot.
      this.#emit({ classId, attribute: 'removed', before, after: undefined });
    });
  }

  updateClasses(classes: readonly ClassDetails[]): void {
    classes.forEach((candidate: ClassDetails) => {
      const next: ClassDetails = parseClassDetails(candidate, throwInvalidClassDetails);
      const classId: string = next.name;
      const previous: ClassDetails | undefined = this.#classes.get(classId);
      if (!previous) {
        this.#classes.set(classId, next);
        const initialAttributes: ReadonlyMap<keyof ClassDetails, unknown> = attributesOf(next);
        initialAttributes.forEach((value: unknown, attribute: keyof ClassDetails) => {
          // UNTRUST-ALLOW-NULLISH: A new class has no value before insertion; undefined marks the beginning of its attribute history and allows subscribers to distinguish an addition from a modification.
          this.#record(classId, attribute, undefined, value);
        });
        return;
      }
      const previousAttributes: ReadonlyMap<keyof ClassDetails, unknown> = attributesOf(previous);
      const nextAttributes: ReadonlyMap<keyof ClassDetails, unknown> = attributesOf(next);
      const attributes: Set<keyof ClassDetails> = new Set([...previousAttributes.keys(), ...nextAttributes.keys()]);
      attributes.forEach((attribute: keyof ClassDetails) => {
        // UNTRUST-ALLOW-NULLISH: A missing optional class attribute maps to undefined; retaining this value is necessary to record an attribute deletion.
        const before: unknown = previousAttributes.get(attribute);
        // UNTRUST-ALLOW-NULLISH: A missing optional class attribute maps to undefined; retaining this value is necessary to record an attribute deletion.
        const after: unknown = nextAttributes.get(attribute);
        if (sameValue(before, after)) return;
        // UNTRUST-ALLOW-NULLISH: The optional sourceFile deletion branch distinguishes an absent path from a defined path so it can clear auxiliary display-metadata history while still notifying subscribers.
        if (attribute === 'sourceFile' && after === undefined) {
          // Removing an optional source annotation updates subscribers but clears its history because it is display metadata, not diagram content.
          const existingChanges: Map<keyof ClassDetails, unknown[]> | undefined = this.#changes.get(classId);
          if (existingChanges) {
            existingChanges.delete(attribute);
          } else {
            const emptyChanges: Map<keyof ClassDetails, unknown[]> = new Map();
            this.#changes.set(classId, emptyChanges);
          }
          this.#emit({ classId, attribute, before, after });
          return;
        }
        this.#record(classId, attribute, before, after);
      });
      this.#classes.set(classId, next);
    });
  }

  markDeleted(className: string): void {
    const details: ClassDetails | undefined = this.#classes.get(className);
    if (!details || details.state === 'deleted') return;
    const deleted: ClassDetails = {
      name: details.name,
      component: details.component,
      methods: details.methods,
      relations: details.relations,
      state: 'deleted',
    };
    if (details.usage) deleted.usage = details.usage;
    if (details.sourceFile) deleted.sourceFile = details.sourceFile;
    if (details.modifiedAt) deleted.modifiedAt = details.modifiedAt;
    this.updateClasses([deleted]);
  }

  subscribe(classNames: readonly string[], callback: (change: ModelChangeT) => void): () => void {
    const listener: ModelListenerT = { classes: new Set(classNames), callback };
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  registerForChanges(callback: (change: ModelChangeT) => void): () => void {
    return this.subscribe([], callback);
  }

  static parse(classDesc: string): ClassDetails | Error {
    const parsed: ParseResultT = parseDiagram(classDesc);
    if (!parsed.ok) return new Error(parsed.message);
    const diagram: Diagram = parsed.diagram;
    if (diagram.classes?.length) return new Error('Parse one class definition at a time.');
    const isDelegate: boolean = diagram.state === 'delegate';
    let parsedMethods: ClassDetails['methods'];
    if (isDelegate) {
      const overloads: FieldType[][] = [];
      for (const member of diagram.members) overloads.push(parseDelegateMethod(member));
      parsedMethods = [{ name: '', overloads }];
    } else {
      parsedMethods = diagram.members.map(parseClassMember);
    }
    const methods: ClassDetails['methods'] = [];
    for (const member of parsedMethods) {
      const existing: ClassMember | undefined = methods.find((candidate: ClassMember) : unknown => candidate.name === member.name);
      if (existing) existing.overloads.push(...member.overloads);
      else methods.push(member);
    }
    const relations: ClassDetails['relations'] = [];
    for (const relation of diagram.targets) {
      relations.push({
        kind: relation.kind,
        name: relation.name,
        target: relation.target,
        many: relation.multiplicity === 'many',
      });
    }
    const parsedClassDetails: ClassDetails = { name: diagram.title, component: '', methods, relations };
    if (isDelegate) parsedClassDetails.state = 'delegate';
    else if (methods.length === 0 && relations.length === 0) parsedClassDetails.state = 'partial';
    return isClassDetails(parsedClassDetails) ? parsedClassDetails : new Error('Parsed class is invalid.');
  }

  #record(classId: string, attribute: keyof ClassDetails, before: unknown, after: unknown): void {
    let byAttribute: Map<keyof ClassDetails, unknown[]> | undefined = this.#changes.get(classId);
    if (!byAttribute) { byAttribute = new Map(); this.#changes.set(classId, byAttribute); }
    let history: unknown[] | undefined = byAttribute.get(attribute);
    if (!history) { history = [before]; byAttribute.set(attribute, history); }
    history.push(after);
    // UNTRUST-ALLOW-NULLISH: History index zero may be undefined when an attribute did not exist before the first update; that baseline is required for detecting a full revert.
    if (history.length > 1 && sameValue(history[0], after)) {
      byAttribute.delete(attribute);
    }
    this.#emit({ classId, attribute, before, after });
  }

  #emit(change: ModelChangeT): void {
    this.#listeners.forEach((listener: ModelListenerT) => {
      if (listener.classes.size === 0 || listener.classes.has(change.classId)) listener.callback(change);
    });
  }
}

export class Model {
  static #active: ClassWorkspaceModel = new ClassWorkspaceModel();
  #current: ClassWorkspaceModel = new ClassWorkspaceModel();
  static get current(): ClassWorkspaceModel { return Model.#active; }
  static set current(value: ClassWorkspaceModel) { Model.#active = value; }
  get current(): ClassWorkspaceModel { return this.#current; }
  set current(value: ClassWorkspaceModel) { this.#current = value; }
  static parse(classDesc: string): ClassDetails | Error { return ClassWorkspaceModel.parse(classDesc); }

  static decompile(model: ClassDetails): string {
    const members: string[] = model.methods.flatMap((member: ClassMember) : string | readonly string[] => Model.#memberToDslLines(member, model.state === 'delegate'));
    const relations: string[] = model.relations.map((relation: ClassDetails['relations'][number]) : string => `${relation.kind} ${relation.name}: ${relation.target}${relation.many ? '[]' : ''}`);
    return [model.name, ...members, ...relations].join('\n');
  }

  static #memberToDslLines(member: ClassMember, isDelegate: boolean = false): readonly string[] {
    const lines: string[] = [];
    for (const overload of member.overloads) {
      const marker: FieldType | undefined = overload.at(0);
      if (marker?.arg === '+RO' || marker?.arg === '+RW' || marker?.arg === '+GET' || marker?.arg === '+SET' || marker?.arg === '+PROP') {
        lines.push(`  ${member.name}: ${Model.#typeToDsl(marker.t)}`);
        continue;
      }
      // UNTRUST-ALLOW-NULLISH: Most overloads have no return marker; this optional marker preserves the distinction between a void-style overload and one with an explicit return type.
      const returnType: FieldType | undefined = marker?.arg === '+RET' ? marker : undefined;
      const parameters: ArgsListT = returnType ? overload.slice(1) : overload;
      let callableName: string = '';
      if (member.name) callableName = member.name;
      else if (isDelegate) callableName = '@delegate';
      const callable: string = `  ${callableName}(${parameters.map((argument: FieldType) : string => `${argument.arg}: ${Model.#typeToDsl(argument.t)}`).join(', ')})`;
      lines.push(returnType ? `${callable} => ${Model.#typeToDsl(returnType.t)}` : callable);
    }
    return lines;
  }

  static #typeToDsl(type: CompositeTypeT): string {
    if (typeof type === 'string') return type;
    if (Array.isArray(type)) return type.map((value: string) : string => `'${value}'`).join(' | ');
    return `{ ${Array.from(type.entries(), ([name, value]: [string, CompositeTypeT]) : string => `${name}: ${Model.#typeToDsl(value)}`).join(', ')} }`;
  }
}
