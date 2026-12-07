import { JsonMap } from '@codaigram/shared/json-map';

export interface ClassDetails {
  name: string;
  usage: 'ex'|'dto'|undefined;
  sourceFile?: string;
  modifiedAt: string;
  relations: {
    kind: 'OWNS' | 'REF';
    name: string; // this is a comment
    many: '1'|'*'|'+' }[]; // another comment
  state?: string;
}
