import type { ArchitecturalModule } from '../architecture/index';
import { logAndThrow, loggedFetch } from '../client_utils/index.js';
import { isClassDetails, isClassMember, parseClassDetails, type ClassDetails, type ClassMember } from '@codaigram/shared/class-types';
import type { UnknownJsonRecord } from '@codaigram/shared/unknown-json-record';

export declare abstract class ClassInventoryApiModule extends ArchitecturalModule {}

export type MemberChangeStatusT = 'changed' | 'deleted';
export interface MemberChange {
  name: string;
  status: MemberChangeStatusT;
  member?: ClassMember;
}
export type MemberChangeT = MemberChange;
export type ClassMemberChangesT = ReadonlyMap<string, readonly MemberChangeT[]>;
export interface ClassInventory {
  classes: ClassDetails[];
  memberChanges: ClassMemberChangesT;
}
export type ClassInventoryT = ClassInventory;

// TEMPORARY COMPONENT FILTER FEATURE: Remove this endpoint helper together with the component selector if temporary graph filtering is retired.
export async function loadComponentNames(signal: AbortSignal, projectName: string): Promise<string[]> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getComponents`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load component names.'));
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every((item: unknown) : boolean => typeof item === 'string')) logAndThrow(new Error('Invalid component names response.'));
  return data;
}

interface GetClassesResponseJson {
  readonly classes: unknown[];
  readonly lastChange?: unknown;
}

interface LastClassChangeJson {
  readonly classes: unknown[];
}

interface ChangedClassJson {
  readonly name: string;
  readonly changes: unknown[];
}

interface MemberDeltaJson {
  readonly kind: 'member';
  readonly before: unknown;
  readonly after: unknown;
}

export async function loadClassDetails(signal: AbortSignal, projectName: string, component: string = '*'): Promise<ClassInventoryT> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getClasses?component=${encodeURIComponent(component)}`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load class details.'));
  const data: unknown = await response.json();
  if (!isGetClassesResponseJson(data) || !data.classes.every(isClassDetails)) logAndThrow(new Error('Invalid class details response.'));
  return {
    classes: data.classes.map((item: unknown) : ClassDetails => parseClassDetails(item, logAndThrow)),
    memberChanges: memberChanges(data),
  };
}

function isGetClassesResponseJson(value: unknown): value is UnknownJsonRecord & GetClassesResponseJson {
  return isRecord(value) && 'classes' in value && Array.isArray(value.classes);
}

function isLastClassChangeJson(value: unknown): value is UnknownJsonRecord & LastClassChangeJson {
  return isRecord(value) && 'classes' in value && Array.isArray(value.classes);
}

function isChangedClassJson(value: unknown): value is UnknownJsonRecord & ChangedClassJson {
  return isRecord(value) && typeof value.name === 'string' && Array.isArray(value.changes);
}

function isMemberDeltaJson(value: unknown): value is UnknownJsonRecord & MemberDeltaJson {
  return isRecord(value) && value.kind === 'member' && 'before' in value && 'after' in value;
}

function isRecord(value: unknown): value is UnknownJsonRecord {
  // UNTRUST-ALLOW-NULLISH: HTTP JSON can contain null at every object position, so this boundary helper rejects null before later code reads named fields from an untrusted value.
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function memberChanges(data: GetClassesResponseJson): ClassMemberChangesT {
  const result: Map<string, MemberChangeT[]> = new Map();
  if (!('lastChange' in data) || !isLastClassChangeJson(data.lastChange)) return result;
  data.lastChange.classes.forEach((classChange: unknown): void => collectClassMemberChanges(classChange, result));
  return result;
}

function collectClassMemberChanges(classChange: unknown, result: Map<string, MemberChangeT[]>): void {
  if (!isChangedClassJson(classChange)) return;
  const changes: MemberChangeT[] = [];
  classChange.changes.forEach((change: unknown): void => collectMemberChange(change, changes));
  if (changes.length > 0) result.set(classChange.name, changes);
}

function collectMemberChange(change: unknown, changes: MemberChangeT[]): void {
  if (!isMemberDeltaJson(change)) return;
  const before: unknown = change.before;
  const after: unknown = change.after;
  if (after === 'absent' && isClassMember(before)) {
    const member: ClassMember = before as ClassMember;
    changes.push({
      name: member.name,
      status: 'deleted',
      member: parseMember(member),
    });
  } else if (after !== 'absent' && isClassMember(after)) {
    const member: ClassMember = after as ClassMember;
    changes.push({ name: member.name, status: 'changed' });
  }
}

function parseMember(value: ClassMember): ClassMember {
  const parsed: ClassDetails = parseClassDetails({ name: 'Member', methods: [value], relations: [] }, logAndThrow);
  return parsed.methods[0]!;
}

