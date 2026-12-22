import { describe } from "node:test";
import { registerClassDetailsCase } from "./cases/class-details.case.js";
import { registerGetClassesCase } from "./cases/get-classes.case.js";
import { registerGetComponentsCase } from "./cases/get-components.case.js";
import { registerGetScannedFoldersCase } from "./cases/get-scanned-folders.case.js";
import { registerInvalidInputCase } from "./cases/invalid-input.case.js";
import { registerInvalidUpdateCase } from "./cases/invalid-update.case.js";
import { registerOversizeUpdateCase } from "./cases/oversize-update.case.js";
import { registerUpdateClassesCase } from "./cases/update-classes.case.js";
import { registerProjectIsolationCase } from "./cases/project-isolation.case.js";
import { registerClassBatchLimitCase } from "./cases/class-batch-limit.case.js";
import { registerGetClassesComponentChangesCase } from "./cases/get-classes-component-changes.case.js";
describe("class details API", registerClassDetailsCases);

function registerClassDetailsCases(): void {
  registerClassDetailsCase();
  registerGetClassesCase();
  registerGetComponentsCase();
  registerGetScannedFoldersCase();
  registerUpdateClassesCase();
  registerInvalidUpdateCase();
  registerOversizeUpdateCase();
  registerInvalidInputCase();
  registerProjectIsolationCase();
  registerClassBatchLimitCase();
  registerGetClassesComponentChangesCase();
}
