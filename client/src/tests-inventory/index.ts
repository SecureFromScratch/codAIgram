import type { ArchitecturalModule } from '../architecture/index';
import { logAndThrow, loggedFetch } from '../client_utils/index.js';
import type { WorkspaceRelativeFile, TestTypeT } from '@codaigram/shared/model/test';
import { isSafeTestFlowPath } from '../bridge-protocol/index';

export interface TestCaseDetails {
  group: string;
  name: string;
  description: string;
  lastChangedAt: string;
  testType?: TestTypeT;
  flowFile?: WorkspaceRelativeFile;
}

export async function loadTestsInventory(signal: AbortSignal, projectName: string): Promise<TestCaseDetails[]> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getTests`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load tests inventory.'));
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isTestCaseDetails)) logAndThrow(new Error('Invalid tests inventory response.'));
  return data;
}

export function isTestCaseDetails(value: unknown): value is TestCaseDetails {
  // UNTRUST-ALLOW-NULLISH: JSON from the HTTP boundary may contain null; this guard excludes it before checking properties and admitting a value into the application.
  if (!(typeof value === 'object' && value !== null && 'group' in value && typeof value.group === 'string' && 'name' in value && typeof value.name === 'string' && 'description' in value && typeof value.description === 'string' && 'lastChangedAt' in value && typeof value.lastChangedAt === 'string')) return false;
  if ('testType' in value && value.testType !== 'webapi' && value.testType !== 'internalApi' && value.testType !== 'playwright' && value.testType !== 'vscodeApiMock' && value.testType !== 'vscodeHostIntegration') return false;
  if (!('flowFile' in value)) return true;
  const flowFile: unknown = value.flowFile;
  return typeof flowFile === 'object' && flowFile !== null && 'workspaceFolder' in flowFile && typeof flowFile.workspaceFolder === 'string' && 'path' in flowFile && isSafeTestFlowPath(flowFile.path);
}

export declare abstract class TestInventoryApiModule extends ArchitecturalModule {}
