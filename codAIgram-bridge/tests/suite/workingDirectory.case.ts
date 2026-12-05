import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { validateWorkingDirectory } from "../../src/workingDirectory";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "authorizes canonical directories within the workspace",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Validate workspace working directories and reject traversal and symlink escapes." }]
  }
};

export function registerWorkingDirectoryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const temporaryRoot: string = await fs.mkdtemp(path.resolve(__dirname, "../../../working-directory-test-"));
    try {
      const root: string = path.join(temporaryRoot, "workspace");
      const child: string = path.join(root, "child");
      const outside: string = path.join(temporaryRoot, "workspace-other");
      const file: string = path.join(root, "file.txt");
      const escape: string = path.join(root, "escape");
      const insideLink: string = path.join(root, "inside-link");
      await fs.mkdir(child, { recursive: true });
      await fs.mkdir(outside);
      await fs.writeFile(file, "test");
      let symlinksAvailable: boolean = true;
      try {
        await fs.symlink(outside, escape, "dir");
        await fs.symlink(child, insideLink, "dir");
      } catch (error: unknown) {
        console.warn("Symlink creation unavailable for this test host.", error);
        const code: string | undefined = (error as { code?: string }).code;
        if (code !== "EPERM" && code !== "EACCES") {
          const unexpectedSymlinkCreationFailure: string = `Unexpected symlink creation failure: ${String(error)}`;
          assert.fail(unexpectedSymlinkCreationFailure);
        }
        symlinksAvailable = false;
      }
      const ValidateWorkingDirectory: unknown = (await validateWorkingDirectory(root, root))._unsafeUnwrap();
      const expectedValidateWorkingDirectory: unknown = await fs.realpath(root);
      assert.strictEqual(ValidateWorkingDirectory, expectedValidateWorkingDirectory);
      const childCanonicalDirectory: unknown = (await validateWorkingDirectory(root, child))._unsafeUnwrap();
      const expectedChildCanonicalDirectory: unknown = await fs.realpath(child);
      assert.strictEqual(childCanonicalDirectory, expectedChildCanonicalDirectory);
      if (symlinksAvailable) {
        const ValidateWorkingDirectory: unknown = (await validateWorkingDirectory(root, insideLink))._unsafeUnwrap();
        const expectedValidateWorkingDirectory: unknown = await fs.realpath(child);
        assert.strictEqual(ValidateWorkingDirectory, expectedValidateWorkingDirectory);
      }
      const ValidateWorkingDirectoryError: unknown = (await validateWorkingDirectory(root, outside))._unsafeUnwrapErr();
      assert.strictEqual(ValidateWorkingDirectoryError, "outside_workspace");
      const traversalDirectoryError: unknown = (await validateWorkingDirectory(root, path.join(root, "..", "workspace-other")))._unsafeUnwrapErr();
      assert.strictEqual(traversalDirectoryError, "outside_workspace");
      if (symlinksAvailable) {
        const ValidateWorkingDirectoryError: unknown = (await validateWorkingDirectory(root, escape))._unsafeUnwrapErr();
        assert.strictEqual(ValidateWorkingDirectoryError, "outside_workspace");
      }
      const fileCandidateError: unknown = (await validateWorkingDirectory(root, file))._unsafeUnwrapErr();
      assert.strictEqual(fileCandidateError, "invalid_candidate");
      const missingCandidateError: unknown = (await validateWorkingDirectory(root, path.join(root, "missing")))._unsafeUnwrapErr();
      assert.strictEqual(missingCandidateError, "invalid_candidate");
      const relativeCandidateError: unknown = (await validateWorkingDirectory(root, "relative"))._unsafeUnwrapErr();
      assert.strictEqual(relativeCandidateError, "invalid_candidate");
      const fileWorkspaceRootError: unknown = (await validateWorkingDirectory(file, child))._unsafeUnwrapErr();
      assert.strictEqual(fileWorkspaceRootError, "invalid_workspace_root");
    } finally {
      await fs.rm(temporaryRoot, { recursive: true, force: true });
    }
  });
}
