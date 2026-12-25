import { requireListeningPort } from '../../server-address.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import type { ClassMemberOverloadT, ClassMemberT, ClassRelationT, ClassStateT, ClassUsageT } from "@codaigram/shared/class-types";
import { StringLiteral, TypeExpression, type CompositeTypeValueT } from "@codaigram/shared/class-types";
import type { CompositeTypeMap } from '@codaigram/shared/class-types';
import { JsonMap } from '@untrust/vv/zod';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { classDetailsFromJson } from '../support/class-history-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "updates classes with every structured member form",
  testType: 'webapi',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "in server api test - expand classesDetails/updateClasses test to test for the following connection type between classes:\nOWNS\nREF\nUNK\nalso expand these tests to code editor in classes editing page. and the supported dsl." },
      { when: "2026/11/15 09:35", text: "1\\) make sure the api tests try to updateClasses with a mix of single-overload-method, several-overloaded method, radonly variable ,mutable variable, property with get+set\n\nTest that returned classes contain all information updated.\n\n2\\) make sure api tests for updating classes succeed.\n\n3\\) make sure scanner update classes test stores all information ion server and retrieves it back" },
      { when: "2026/11/15 23:42", text: "add a test in scanner - classes that are thrown or used with logAndThrow are marked as usage: ex (add a server supported \"usage\" field to a class's details - modify server tests to check it is supported as well," },
      { when: "2026/11/16 00:00", text: "add a server test - calling getRevisionIds(howFarBack) - returns a reverse datetime ordered list of the revision names stored when updates were perrformed. combine this either as part-of or right-after the tests performing an updateClasses to se if the new revision id is returned. howFarBack of 0 returns latest revision id. after you have theses new tests, add logic to test this also with the mock project tests in scanner. then - finally - you can use this definition for the visual tests.\npencil emoji means arguments are reference-type and mutable. if server doesn't have it yet - add a test to the server that args can be marked as either mutable (m), immutable (x), or readonly (r)" },
    ],
  },
};

type CompositeTypeJsonT = string | string[] | JsonMap<CodingIdentifier, CompositeTypeJsonT>;
interface ApiClassUpdateOverload { args: { arg: string; t: CompositeTypeJsonT }[]; }
interface ApiClassUpdateMethod {
  name: string;
  overloads: ApiClassUpdateOverload[];
}
interface ApiClassUpdateRelation {
  kind: 'OWNS' | 'REF' | 'UNK';
  name: string;
  target: string;
  // UNTRUST-ALLOW-BOOLEAN: The API payload intentionally retains the established true/false multiplicity wire contract so this integration test can assert server compatibility with current clients.
  many: boolean;
  member?: string;
}
interface ApiClassUpdate {
  name: string;
  component: string;
  usage?: ClassUsageT;
  sourceFile?: string;
  modifiedAt?: string;
  methods: ApiClassUpdateMethod[];
  relations: ApiClassUpdateRelation[];
  state?: ClassStateT;
}
export function registerUpdateClassesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: Server =
      createApp(new MemoryClassRepository()).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) =>
        server.once("listening", resolve),
      );
      const port: number = requireListeningPort(server);
      const base: string = `http://127.0.0.1:${String(port)}/api/mock-project`;
      const updates: readonly ClassDetailsT[] = [
        classDetailsFromJson({
          name: "NewClass",
          component: '',
          usage: "ex",
          sourceFile: "src/new-class.ts",
          modifiedAt: "2026-11-15T09:35:00.000Z",
          methods: [
            { 
              name: "run", 
              overloads: [{
                args: [
                { arg: "values", t: "string[]" },
                { arg: "value", t: "string" },
                { arg: "items", t: "readonly string[]" },
              ]
              }] 
            },
            {
              name: "lookup",
              overloads: [
                { args: [{ arg: "name", t: "string" }] },
                { args: [{ arg: "index", t: "number" }] },
              ],
            },
            { 
              name: "identifier", 
              overloads: [{ args: [{ arg: "+RO", t: "string" }] }] 
            },
            { 
              name: "enabled", 
              overloads: [{ args: [{ arg: "+RW", t: "boolean" }] }] 
            },
            { 
              name: "status", 
              overloads: [{ args: [{ arg: "+PROP", t: "Status" }] }] 
            },
            {
              name: "configuration",
              overloads: [{
                args: [{
                  arg: "+RO",
                  t: { mode: "string", limits: { maximum: "number" } }
                }]
              }],
            },
          ],
          relations: [
            {
              kind: "OWNS",
              name: "owned",
              target: "OwnedClass",
              many: true,
            },
            {
              kind: "REF",
              name: "reference",
              target: "ReferencedClass",
              many: false,
            },
            {
              kind: "UNK",
              name: "unknown",
              target: "UnknownClass",
              many: true,
            },
          ],
          
        }),
        classDetailsFromJson({
          name: "Class",
          component: '',
          methods: [{ name: "inspect", overloads: [{ args: [] }] }],
          relations: [],
          
        }),
      ];
      const apiUpdates: ApiClassUpdate[] = updates.map(toApiClassUpdate);
      const response: Response = await loggedFetch(`${base}/updateClasses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { kind: 'user', name: 'api-test', version: 'v1' },
          classes: apiUpdates,
        }),
      });
      assert.equal(response.status, 200);
      const read: Response = await loggedFetch(`${base}/classesDetails`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classNames: ["NewClass", "Class"] }),
      });
      const persistedClassUpdates: unknown = await read.json();
      const expectedPersistedClassUpdates: unknown = JSON.parse(JSON.stringify(updates));
      assert.deepEqual(persistedClassUpdates, expectedPersistedClassUpdates);
      const latest: Response = await loggedFetch(`${base}/getRevisionIds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ howFarBack: 0 }),
      });
      const latestRevisionIds: unknown = await latest.json();
      const expectedLatestRevisionIds: string[] = ["v1"];
      assert.deepEqual(latestRevisionIds, expectedLatestRevisionIds);
      const second: Response = await loggedFetch(`${base}/updateClasses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { kind: 'user', name: 'api-test', version: 'v2' },
          classes: [{ name: 'NewClass', methods: [], relations: [], }],
        }),
      });
      assert.equal(second.status, 200);
      const history: Response = await loggedFetch(`${base}/getRevisionIds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ howFarBack: 1 }),
      });
      const recentRevisionIds: unknown = await history.json();
      const expectedRecentRevisionIds: string[] = ["v2", "v1"];
      assert.deepEqual(recentRevisionIds, expectedRecentRevisionIds);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error?: Error) =>
          error ? reject(error) : resolve(),
        ),
      );
    }
  });
}

function toApiClassUpdate(item: ClassDetailsT): ApiClassUpdate {
  const mapped: ApiClassUpdate = {
    name: item.name.exposeUnchecked(),
    component: item.component === '' ? '' : item.component.exposeUnchecked(),
    methods: item.methods.map(toApiClassUpdateMethod),
    relations: item.relations.map(toApiClassUpdateRelation),
  };
  if (item.usage) mapped.usage = item.usage;
  mapped.sourceFile = item.sourceFile === 'editor' ? 'editor' : item.sourceFile.exposeUnchecked();
  if (item.modifiedAt) mapped.modifiedAt = item.modifiedAt.exposeUnchecked();
  if (item.state) mapped.state = item.state;
  return mapped;
}

function toApiClassUpdateRelation(relation: ClassRelationT): ApiClassUpdateRelation {
  const mappedRelation: ApiClassUpdateRelation = {
    kind: relation.kind,
    name: typeof relation.name === 'string' ? relation.name : relation.name.exposeUnchecked(),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
  };
  if (relation.member) mappedRelation.member = relation.member.exposeUnchecked();
  return mappedRelation;
}

function toApiClassUpdateMethod(member: ClassMemberT): ApiClassUpdateMethod {
  return {
    name: typeof member.name === 'string' ? member.name : member.name.exposeUnchecked(),
    overloads: member.overloads.map(toApiClassUpdateOverload),
  };
}

function toApiClassUpdateOverload(overload: ClassMemberOverloadT): ApiClassUpdateOverload {
  return {
    args: overload.args.map((field): { arg: string; t: CompositeTypeJsonT } => ({
      arg: typeof field.arg === 'string' ? field.arg : field.arg.exposeUnchecked(),
      t: exposeCompositeType(field.t),
    })),
  };
}

function exposeCompositeType(value: CompositeTypeValueT): CompositeTypeJsonT {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  if (isCompositeTypeMap(value)) {
    const result: JsonMap<CodingIdentifier, CompositeTypeJsonT> = new JsonMap<CodingIdentifier, CompositeTypeJsonT>();
    for (const [key, child] of value.entries()) result.set(key, exposeCompositeType(child));
    return result;
  }
  return value.map((item: StringLiteral): string => item.exposeUnchecked());
}

function isCompositeTypeMap(value: CompositeTypeValueT): value is CompositeTypeMap {
  return value instanceof JsonMap;
}
