import { describe } from "node:test";
import { registerPersistAndReadCase } from "./cases/persist-and-read.case.js";
import { registerRequestedOrderCase } from "./cases/requested-order.case.js";
import { registerClassHistoryCase } from "./cases/class-history.case.js";
import { registerClassHistoryConcurrencyCase } from "./cases/class-history-concurrency.case.js";
import { registerClassStorageRejectsRemovedShapeCase } from "./cases/class-storage-rejects-removed-shape.case.js";
import { registerClassRenameDeleteCase } from "./cases/class-rename-delete.case.js";
import { registerClassUnversionedStorageCase } from "./cases/class-unversioned-storage.case.js";
import { registerProjectIsolationCase } from "./cases/project-isolation.case.js";
describe("Firestore class repository", registerFirestoreRepositoryCases);

function registerFirestoreRepositoryCases(): void {
  registerPersistAndReadCase();
  registerRequestedOrderCase();
  registerClassHistoryCase();
  registerClassHistoryConcurrencyCase();
  registerClassStorageRejectsRemovedShapeCase();
  registerClassRenameDeleteCase();
  registerClassUnversionedStorageCase();
  registerProjectIsolationCase();
}
