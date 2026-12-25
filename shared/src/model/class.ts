import type { ClassDetailsT } from '../class-types.js';

export type ScannedClassDeclarationT = 'CLASS' | 'INTERFACE' | 'TYPE_ALIAS' | 'MODULE';
export type ScannedClassT = ClassDetailsT & { readonly declaration: ScannedClassDeclarationT };

export interface ScannedUnknownRelation {
  readonly kind: 'UNK';
  readonly name: string;
  readonly member?: string;
  readonly target: string;
  // UNTRUST-ALLOW-BOOLEAN: This preserves the existing public class-details wire contract; callers expect boolean multiplicity, so changing it would break compatibility across scanned and stored class data.
  readonly many: boolean;
}
export interface StoredScannedClass {
  name: string;
  component: string;
  sourceFile?: string;
  state?: 'partial' | 'deleted' | 'delegate' | 'union' | 'alias' | 'module';
}
