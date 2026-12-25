import { requireListeningPort } from '../../server-address.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { loggedFetch, logAndThrow } from '../../../dist/server_utils.js';
import type { ClassUpdate, MemberUpdate, OverloadUpdate, RelationUpdate } from '../../../dist/class-revision.js';
import { onlyForTests } from '@codaigram/shared/class-types';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { DatabaseClassChange, DatabaseClassDelta } from '../../../dist/memory-repository.js';

export interface ClassResponseLastChange extends DatabaseClassChange {
  classes: DatabaseClassDelta[];
}

export interface ClassResponse {
  classes: ClassDetailsT[];
  lastChange: ClassResponseLastChange;
}

interface ObjectWithClassResponseFields {
  readonly classes?: unknown;
  readonly lastChange?: unknown;
}

export function classDetailsFromJson(value: unknown): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse(value);
}

export function classDetailsArrayFromJson(value: unknown): ClassDetailsT[] {
  if (!Array.isArray(value)) logAndThrow(new Error('Expected a class details array.'));
  return value.map(classDetailsFromJson);
}

export function classDetailsFromResponseJson(value: unknown): ClassDetailsT[] {
  if (!isObjectRecord(value) || !('classes' in value)) logAndThrow(new Error('Expected a class response with a classes field.'));
  return classDetailsArrayFromJson(value.classes);
}

export function classResponseFromJson(value: unknown): ClassResponse {
  if (!isObjectRecord(value) || !Array.isArray(value.classes) || !isObjectRecord(value.lastChange) || !Array.isArray(value.lastChange.classes)) {
    logAndThrow(new Error('Expected a class response with classes and lastChange arrays.'));
  }
  return {
    classes: classDetailsArrayFromJson(value.classes),
    lastChange: value.lastChange as unknown as ClassResponseLastChange,
  };
}

function isObjectRecord(value: unknown): value is ObjectWithClassResponseFields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface CurrentRelationDto {
  kind: 'OWNS' | 'REF';
  name: string;
  target: string;
  // UNTRUST-ALLOW-BOOLEAN: The current class DTO API persists boolean multiplicity; keep this test fixture aligned with that legacy wire shape until the API contract changes.
  many: boolean;
}

export interface Origin {
  kind: 'scan' | 'ai' | 'user';
  name: string;
  version: string
}
export interface Overload {
  args: { arg: string; t: string }[];
  origin: Origin;
  modifies?: string
}
interface Member {
  name: string;
  overloads: Overload[];
  origin: Origin;
  modifies?: string
}
interface Relation {
  kind: 'OWNS' | 'REF';
  name: string;
  target: string;
  // UNTRUST-ALLOW-BOOLEAN: The tested relationship DTO intentionally preserves the established boolean multiplicity at the API boundary instead of changing the client contract.
  many: boolean;
  origin: Origin;
  modifies?: string
}
export interface ClassDto {
  name: string;
  component: string;
  methods: Member[];
  relations: Relation[];
  state?: 'partial' | 'deleted';
}
export interface CurrentClassDto {
  name: string;
  component: string;
  methods: CurrentClassMethodDto[];
  relations: CurrentRelationDto[];
  state?: 'partial' | 'deleted';
}
export interface CurrentClassOverloadDto {
  arg: string;
  t: string;
}
export interface CurrentClassMethodDto {
  name: string;
  overloads: CurrentClassOverloadDto[][];
}
export interface CurrentClassOverloadWithArgumentsDto {
  args: CurrentClassOverloadDto[];
}
export interface CurrentClassMethodWithArgumentsDto {
  name: string;
  overloads: CurrentClassOverloadWithArgumentsDto[];
}
export interface Change {
  origin: Origin;
  when: string;
}
export type HistoryMemberT = Omit<Member, 'overloads'> & {
  status: 'active' | 'deleted';
  history: Change[];
  overloads: (Overload & { status: 'active' | 'deleted'; history: Change[] })[]
};
export type HistoryRelationT = Relation & { status: 'active' | 'deleted'; history: Change[] };
export interface ClassHistory {
  name: string;
  methods: HistoryMemberT[];
  relations: HistoryRelationT[]
}

export const SCAN: Origin = {
  kind: 'scan',
  name: 'scanner-os-user',
  version: 'scan-v1'
};
export const AI: Origin = { kind: 'ai', name: 'assistant', version: 'ai-v2' };
export const USER: Origin = {
  kind: 'user',
  name: 'yariv',
  version: '2026-11-15T09:35:00Z'
};

export async function runWithServer(run: (base: string) => Promise<void>): Promise<void> {
  const server: Server = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port: number = requireListeningPort(server);
  try { await run(`http://127.0.0.1:${port}/api/mock-project`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve())); }
}

export async function update(base: string, classDetails: ClassDto, origin: Origin): Promise<void> {
  const snapshot: ClassUpdate = {
    name: classDetails.name,
    component: '',
    methods: classDetails.methods.map(toMemberUpdate),
    relations: classDetails.relations.map(toRelationUpdate),
  };
  const wire: ClassUpdate = {
    name: snapshot.name,
    component: '',
    methods: snapshot.methods,
    relations: snapshot.relations,
  };
  if (classDetails.state) wire.state = classDetails.state;
  const response: Response = await loggedFetch(`${base}/updateClasses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origin, classes: [wire] }),
  });
  assert.equal(response.status, 200);
}

export function initial(): ClassDto {
  return {
    name: 'Notebook',
    component: '',
    methods: [
      {
        name: 'title',
        origin: SCAN,
        overloads: [{ args: [{ arg: '+RO', t: 'string' }], origin: SCAN }]
      },
      {
        name: 'find',
        origin: SCAN,
        overloads: [{ args: [{ arg: 'name', t: 'string' }], origin: SCAN }]
      },
    ],
    relations: [{
      kind: 'OWNS',
      name: 'pages',
      target: 'Page',
      many: true,
      origin: SCAN
    }],
  };
}

export function classData(classDetails: ClassDto): CurrentClassDto {
  return {
    name: classDetails.name,
    component: '',
    methods: classDetails.methods.map(toCurrentMember),
    relations: classDetails.relations.map(toCurrentRelation),
  };
}

function toMemberUpdate(member: Member): MemberUpdate {
  const update: MemberUpdate = {
    name: member.name,
    overloads: member.overloads.map(toOverloadUpdate),
  };
  if (typeof member.modifies === 'string') update.modifies = member.modifies;
  return update;
}

function toOverloadUpdate(overload: Overload): OverloadUpdate {
  const update: OverloadUpdate = { args: overload.args };
  if (typeof overload.modifies === 'string') update.modifies = overload.modifies;
  return update;
}

function toRelationUpdate(relation: Relation): RelationUpdate {
  const update: RelationUpdate = {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
  };
  if (typeof relation.modifies === 'string') update.modifies = relation.modifies;
  return update;
}

function toCurrentMember(member: Member): CurrentClassMethodDto {
  return {
    name: member.name,
    overloads: member.overloads.map(toCurrentOverload),
  };
}

function toCurrentOverload(overload: Overload): CurrentClassOverloadDto[] {
  return overload.args;
}

function toCurrentRelation(relation: Relation): CurrentRelationDto {
  return {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
  };
}

