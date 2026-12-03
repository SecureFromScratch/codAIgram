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
                                        const assertionValue1: unknown = `Unexpected symlink creation failure: ${String(error)}`;
assert.fail(assertionValue1);
                }
                symlinksAvailable = false;
            }
                        const assertionValue2: unknown = (await validateWorkingDirectory(root, root))._unsafeUnwrap();
const assertionValue3: unknown = await fs.realpath(root);
assert.strictEqual(assertionValue2, assertionValue3);
                        const assertionValue4: unknown = (await validateWorkingDirectory(root, child))._unsafeUnwrap();
const assertionValue5: unknown = await fs.realpath(child);
assert.strictEqual(assertionValue4, assertionValue5);
            if (symlinksAvailable) {
                                const assertionValue6: unknown = (await validateWorkingDirectory(root, insideLink))._unsafeUnwrap();
const assertionValue7: unknown = await fs.realpath(child);
assert.strictEqual(assertionValue6, assertionValue7);
            }
                        const assertionValue8: unknown = (await validateWorkingDirectory(root, outside))._unsafeUnwrapErr();
assert.strictEqual(assertionValue8, "outside_workspace");
                        const assertionValue9: unknown = (await validateWorkingDirectory(root, path.join(root, "..", "workspace-other")))._unsafeUnwrapErr();
assert.strictEqual(assertionValue9, "outside_workspace");
            if (symlinksAvailable) {
                                const assertionValue10: unknown = (await validateWorkingDirectory(root, escape))._unsafeUnwrapErr();
assert.strictEqual(assertionValue10, "outside_workspace");
            }
                        const assertionValue11: unknown = (await validateWorkingDirectory(root, file))._unsafeUnwrapErr();
assert.strictEqual(assertionValue11, "invalid_candidate");
                        const assertionValue12: unknown = (await validateWorkingDirectory(root, path.join(root, "missing")))._unsafeUnwrapErr();
assert.strictEqual(assertionValue12, "invalid_candidate");
                        const assertionValue13: unknown = (await validateWorkingDirectory(root, "relative"))._unsafeUnwrapErr();
assert.strictEqual(assertionValue13, "invalid_candidate");
                        const assertionValue14: unknown = (await validateWorkingDirectory(file, child))._unsafeUnwrapErr();
assert.strictEqual(assertionValue14, "invalid_workspace_root");
        } finally {
            await fs.rm(temporaryRoot, { recursive: true, force: true });
        }
    });
}
