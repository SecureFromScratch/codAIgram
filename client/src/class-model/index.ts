import type { ArchitecturalModule } from '../architecture/index';
import { parseClassDetails, type ClassDetails } from '@codaigram/shared/class-types';
import { err, ok, type Result } from 'neverthrow';
import { parseClassDescription } from '../class-parser/index';
import { ModelChangeListeners, type ModelChangeT } from '../model-events/index';
export type { ModelChange, ModelChangeT } from '../model-events/index';

export declare abstract class ClassModelModule extends ArchitecturalModule {}

type InitializationStateT = 'uninitialized' | 'initialized';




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
  readonly #listeners: ModelChangeListeners = new ModelChangeListeners();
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
    return this.#listeners.subscribe(classNames, callback);
  }

  registerForChanges(callback: (change: ModelChangeT) => void): () => void {
    return this.subscribe([], callback);
  }

  static parse(classDesc: string): ClassDetails | Error { return parseClassDescription(classDesc); }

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
    this.#listeners.emit(change);
  }
}

