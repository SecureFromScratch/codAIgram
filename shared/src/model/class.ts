import type { ClassDetails } from '../class-types.js';

export type ScannedClassT = ClassDetails & {
  readonly declaration: 'CLASS' | 'INTERFACE' | 'TYPE_ALIAS' | 'MODULE';
};

export interface ScannedUnknownRelation {
  readonly kind: 'UNK';
  readonly name: string;
  readonly member?: string;
  readonly target: string;
  // UNTRUST-ALLOW-BOOLEAN: This preserves the existing public class-details wire contract; callers expect boolean multiplicity, so changing it would break compatibility across scanned and stored class data.
  readonly many: boolean;
}
export type ScannedUnknownRelationT = ScannedUnknownRelation;

export interface StoredScannedClass {
  name: string;
  component: string;
  sourceFile?: string;
  state?: 'partial' | 'deleted' | 'delegate' | 'union' | 'alias' | 'module';
}
export type StoredScannedClassT = StoredScannedClass;
