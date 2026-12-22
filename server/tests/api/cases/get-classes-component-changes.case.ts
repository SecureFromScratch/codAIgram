import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { loggedFetch } from '../../../dist/server_utils.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'filters latest class changes by component while retaining moves out',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/06 00:00', text: 'Filter getClasses.lastChange.classes to the requested component, retaining a class change when it moves out of that component.' },
    ],
  },
};

interface ClassChangeDetail {
  readonly kind: string;
  readonly before?: unknown;
  readonly after?: unknown;
}

interface ClassChangeSummary {
  readonly name: string;
  readonly changes: readonly ClassChangeDetail[];
}

interface GetClassesItem {
  readonly name: string;
  readonly component: string;
}

interface GetClassesResponse {
  readonly classes: readonly GetClassesItem[];
  readonly lastChange?: { readonly classes?: readonly ClassChangeSummary[] };
}

export function registerGetClassesComponentChangesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(repository).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const base: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
      const initialUpdateResponse: Response = await loggedFetch(`${base}/updateClasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { kind: 'scan', name: 'yariv', version: 'components-v1' },
          classes: [
            {
              name: 'FeatureClass',
              component: 'feature',
              methods: [],
              relations: [],
            },
            {
              name: 'ArchiveClass',
              component: 'archive',
              methods: [],
              relations: [],
            },
          ],
        }),
      });
      assert.equal(initialUpdateResponse.status, 200);
      const initialFeatureResponse: Response = await loggedFetch(`${base}/getClasses?component=feature`);
      const initialFeatureResult: GetClassesResponse = await initialFeatureResponse.json() as GetClassesResponse;
      const initialFeatureClassNames: string[] = initialFeatureResult.lastChange?.classes?.map((item: ClassChangeSummary): string => item.name) ?? [];
      assert.deepEqual(initialFeatureClassNames, ['FeatureClass']);

      const movedClassUpdateResponse: Response = await loggedFetch(`${base}/updateClasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { kind: 'scan', name: 'yariv', version: 'components-v2' },
          classes: [
            {
              name: 'FeatureClass',
              component: 'archive',
              methods: [],
              relations: [],
            },
            {
              name: 'ArchiveClass',
              component: 'archive',
              methods: [],
              relations: [],
              sourceFile: 'src/archive.ts',
            },
          ],
        }),
      });
      assert.equal(movedClassUpdateResponse.status, 200);

      const featureResponse: Response = await loggedFetch(`${base}/getClasses?component=feature`);
      const featureResult: GetClassesResponse = await featureResponse.json() as GetClassesResponse;
      assert.deepEqual(featureResult.classes, []);
      const featureChangeClassNames: string[] = featureResult.lastChange?.classes?.map((item: ClassChangeSummary): string => item.name) ?? [];
      assert.deepEqual(featureChangeClassNames, ['FeatureClass']);
      const movedComponentChange: ClassChangeSummary | undefined = featureResult.lastChange?.classes?.[0];
      const movedComponentWasRecorded: boolean = movedComponentChange?.changes.some((change: ClassChangeDetail): boolean => change.kind === 'component' && change.before === 'feature' && change.after === 'archive') ?? false;
      assert.ok(movedComponentWasRecorded);

      const archiveResponse: Response = await loggedFetch(`${base}/getClasses?component=archive`);
      const archiveResult: GetClassesResponse = await archiveResponse.json() as GetClassesResponse;
      const archiveClassNames: string[] = archiveResult.classes.map((item: GetClassesItem): string => item.name);
      assert.deepEqual(archiveClassNames, ['ArchiveClass', 'FeatureClass']);
      const archiveChangeClassNames: string[] = archiveResult.lastChange?.classes?.map((item: ClassChangeSummary): string => item.name).sort() ?? [];
      assert.deepEqual(archiveChangeClassNames, ['ArchiveClass', 'FeatureClass']);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
    }
  });
}
