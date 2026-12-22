import type { ArchitecturalModule } from '../architecture/index';
import { parseClassDetails, type ClassDetailsT } from '@codaigram/shared/class-types';
import { err, ok, type Result } from 'neverthrow';
import { parseClassDescription } from '../class-parser/index';
import { ModelChangeListeners, type ModelChange } from '../model-events/index';
export type { ModelChange } from '../model-events/index';

export declare abstract class ClassModelModule extends ArchitecturalModule {}

type InitializationStateT = 'uninitialized' | 'initialized';




function sameValue(left: unknown, right: unknown): boolean {
  // UNTRUST-ALLOW-NULLISH: An omitted optional field is represented internally as undefined; compare that absence explicitly before JSON serialization loses it.
  if (left === undefined || right === undefined) return left === right;
  return JSON.stringify(left) === JSON.stringify(right);
}

function attributesOf(details: ClassDetailsT): ReadonlyMap<keyof ClassDetailsT, unknown> {
  return new Map(Object.entries(details) as [keyof ClassDetailsT, unknown][]);
}

function throwInvalidClassDetails(error: Error): never {
  // UNTRUST-ALLOW-UNLOGGED-THROW: This pure model API returns validation errors to its caller; logging belongs at the application boundary where the error is handled.
  throw error;
}

export class ClassWorkspaceModel {
  readonly #classes: Map<string, ClassDetailsT> = new Map();
  readonly #changes: Map<string, Map<keyof ClassDetailsT, unknown[]>> = new Map();
  readonly #listeners: ModelChangeListeners = new ModelChangeListeners();
  #initializationState: InitializationStateT = 'uninitialized';

  get current(): ReadonlyMap<string, ClassDetailsT> { return this.#classes; }
  get changes(): ReadonlyMap<string, ReadonlyMap<keyof ClassDetailsT, readonly unknown[]>> { return this.#changes; }

  getClassNames(): readonly string[] {
    return Array.from(this.#classes.keys());
  }

  getClassChain(rootName: string): readonly ClassDetailsT[] {
    const visited: Set<string> = new Set<string>();
    const ordered: ClassDetailsT[] = [];
    const classNames: readonly string[] = this.getClassNames();
    const visit = (className: string): void => {
      if (visited.has(className)) return;
      const result: Result<ClassDetailsT, Error> = this.tryGetModel(className);
      if (!result.isOk() || result.value.state === 'deleted') return;
      visited.add(className);
      ordered.push(result.value);
      const neighbors: Set<string> = new Set<string>(result.value.relations.map((relation) : string => relation.target.exposeUnchecked()));
      classNames.forEach((candidateName: string) => {
        const candidate: Result<ClassDetailsT, Error> = this.tryGetModel(candidateName);
        if (candidate.isOk() && candidate.value.relations.some((relation) : unknown => relation.target.exposeUnchecked() === className)) neighbors.add(candidateName);
      });
      neighbors.forEach(visit);
    };
    visit(rootName);
    return ordered;
  }

  tryGetModel(className: string): Result<ClassDetailsT, Error> {
    const details: ClassDetailsT | undefined = this.#classes.get(className);
    if (!details) return err(new Error('Class model not found.'));
    return ok(details);
  }

  initClasses(classes: readonly ClassDetailsT[]): void {
    if (this.#initializationState === 'uninitialized' && this.#classes.size === 0 && classes.length > 0) {
      classes.forEach((candidate: ClassDetailsT) => {
        const details: ClassDetailsT = parseClassDetails(candidate, throwInvalidClassDetails);
        this.#classes.set(details.name.exposeUnchecked(), details);
      });
      this.#initializationState = 'initialized';
      return;
    }
    this.#initializationState = 'initialized';
    const previous: Set<string> = new Set(this.#classes.keys());
    classes.forEach((item: ClassDetailsT) => {
      const classId: string = item.name.exposeUnchecked();
      previous.delete(classId);
      this.updateClasses([item]);
    });
    previous.forEach((classId: string) => {
      const before: ClassDetailsT | undefined = this.#classes.get(classId);
      this.#classes.delete(classId);
      this.#changes.delete(classId);
      // UNTRUST-ALLOW-NULLISH: Removed classes have no current value after deletion, and subscribers need that absence to distinguish removal from an empty class snapshot.
      this.#emit({ classId, attribute: 'removed', before, after: undefined });
    });
  }

  updateClasses(classes: readonly ClassDetailsT[]): void {
    classes.forEach((candidate: ClassDetailsT) => {
      const next: ClassDetailsT = parseClassDetails(candidate, throwInvalidClassDetails);
      const classId: string = next.name.exposeUnchecked();
      const previous: ClassDetailsT | undefined = this.#classes.get(classId);
      if (!previous) {
        this.#classes.set(classId, next);
        const initialAttributes: ReadonlyMap<keyof ClassDetailsT, unknown> = attributesOf(next);
        initialAttributes.forEach((value: unknown, attribute: keyof ClassDetailsT) => {
          // UNTRUST-ALLOW-NULLISH: A new class has no value before insertion; undefined marks the beginning of its attribute history and allows subscribers to distinguish an addition from a modification.
          this.#record(classId, attribute, undefined, value);
        });
        return;
      }
      const previousAttributes: ReadonlyMap<keyof ClassDetailsT, unknown> = attributesOf(previous);
      const nextAttributes: ReadonlyMap<keyof ClassDetailsT, unknown> = attributesOf(next);
      const attributes: Set<keyof ClassDetailsT> = new Set([...previousAttributes.keys(), ...nextAttributes.keys()]);
      attributes.forEach((attribute: keyof ClassDetailsT) => {
        // UNTRUST-ALLOW-NULLISH: A missing optional class attribute maps to undefined; retaining this value is necessary to record an attribute deletion.
        const before: unknown = previousAttributes.get(attribute);
        // UNTRUST-ALLOW-NULLISH: A missing optional class attribute maps to undefined; retaining this value is necessary to record an attribute deletion.
        const after: unknown = nextAttributes.get(attribute);
        if (sameValue(before, after)) return;
        // UNTRUST-ALLOW-NULLISH: The optional sourceFile deletion branch distinguishes an absent path from a defined path so it can clear auxiliary display-metadata history while still notifying subscribers.
        if (attribute === 'sourceFile' && after === undefined) {
          // Removing an optional source annotation updates subscribers but clears its history because it is display metadata, not diagram content.
          const existingChanges: Map<keyof ClassDetailsT, unknown[]> | undefined = this.#changes.get(classId);
          if (existingChanges) {
            existingChanges.delete(attribute);
          } else {
            const emptyChanges: Map<keyof ClassDetailsT, unknown[]> = new Map();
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
    const details: ClassDetailsT | undefined = this.#classes.get(className);
    if (!details || details.state === 'deleted') return;
    const deleted: ClassDetailsT = parseClassDetails({ ...details, state: 'deleted' }, throwInvalidClassDetails);
    this.updateClasses([deleted]);
  }

  subscribe(classNames: readonly string[], callback: (change: ModelChange) => void): () => void {
    return this.#listeners.subscribe(classNames, callback);
  }

  registerForChanges(callback: (change: ModelChange) => void): () => void {
    return this.subscribe([], callback);
  }

  static parse(classDesc: string): ClassDetailsT | Error { return parseClassDescription(classDesc); }

  #record(classId: string, attribute: keyof ClassDetailsT, before: unknown, after: unknown): void {
    let byAttribute: Map<keyof ClassDetailsT, unknown[]> | undefined = this.#changes.get(classId);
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

  #emit(change: ModelChange): void {
    this.#listeners.emit(change);
  }
}

