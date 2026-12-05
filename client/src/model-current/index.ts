import type { ArchitecturalModule } from '../architecture/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import { ClassWorkspaceModel } from '../class-model/index';
import { decompileClass } from '../class-decompiler/index';

export declare abstract class ActiveModelModule extends ArchitecturalModule {}

export class Model {
  static #active: ClassWorkspaceModel = new ClassWorkspaceModel();
  #current: ClassWorkspaceModel = new ClassWorkspaceModel();
  static get current(): ClassWorkspaceModel { return Model.#active; }
  static set current(value: ClassWorkspaceModel) { Model.#active = value; }
  get current(): ClassWorkspaceModel { return this.#current; }
  set current(value: ClassWorkspaceModel) { this.#current = value; }
  static parse(classDesc: string): ClassDetails | Error { return ClassWorkspaceModel.parse(classDesc); }

  static decompile(model: ClassDetails): string { return decompileClass(model); }

  

  
}
