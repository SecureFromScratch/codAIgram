import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { ArchitecturalModule } from '../architecture/index';

export declare abstract class ModelEventsModule extends ArchitecturalModule {}

export interface ModelChange {
  classId: string;
  attribute: keyof ClassDetailsT | 'removed';
  before: unknown;
  after: unknown;
}
interface ModelListener {
  classes: ReadonlySet<string>;
  callback: (change: ModelChange) => void;
}

export class ModelChangeListeners {
  readonly #listeners: Set<ModelListener> = new Set();

  subscribe(classNames: readonly string[], callback: (change: ModelChange) => void): () => void {
    const listener: ModelListener = { classes: new Set(classNames), callback };
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  emit(change: ModelChange): void {
    this.#listeners.forEach((listener: ModelListener) => {
      if (listener.classes.size === 0 || listener.classes.has(change.classId)) listener.callback(change);
    });
  }
}
