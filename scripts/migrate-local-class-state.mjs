// LEGACY HANDLING SHOULD BE REMOVED BY 2026/12/01 BY MIGRATING OLD STORAGE TO NEW FORMAT
import { FieldValue, Firestore } from '@google-cloud/firestore';
import { createNonCryptoGuid } from '../server/dist/non-crypto-guid.js';

const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (projectId !== 'demo-codaigram' || !['127.0.0.1:8080', 'localhost:8080'].includes(host)) {
  throw new Error('This script only targets the demo-codaigram workbench emulator on localhost:8080.');
}
if (process.argv.slice(2).some((argument) => argument !== '--apply')) {
  throw new Error('Usage: node scripts/migrate-local-class-state.mjs [--apply]');
}
const apply = process.argv.includes('--apply');
const database = new Firestore({ projectId });
const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function checkValue(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid ${label}.`);
  if ('isPartial' in value && typeof value.isPartial !== 'boolean') throw new Error(`Invalid isPartial in ${label}.`);
  if ('state' in value && value.state !== 'partial' && value.state !== 'deleted') throw new Error(`Invalid state in ${label}.`);
  if ('isPartial' in value && 'state' in value && (value.isPartial !== (value.state === 'partial'))) throw new Error(`Conflicting state in ${label}.`);
  if ('nonCryptoGuid' in value && (typeof value.nonCryptoGuid !== 'string' || !guidPattern.test(value.nonCryptoGuid))) throw new Error(`Invalid nonCryptoGuid in ${label}.`);
}

function changesFor(value, guid, prefix = '') {
  const changes = {};
  if ('isPartial' in value) {
    changes[`${prefix}isPartial`] = FieldValue.delete();
    if (value.isPartial && !('state' in value)) changes[`${prefix}state`] = 'partial';
  }
  if (!value.nonCryptoGuid) changes[`${prefix}nonCryptoGuid`] = guid;
  return changes;
}

try {
  const [legacy, snapshots] = await Promise.all([
    database.collection('classes').get(),
    database.collection('classes_snapshots').get(),
  ]);
  const names = [...new Set([...legacy.docs.map((doc) => doc.id), ...snapshots.docs.map((doc) => doc.id)])].sort();
  let changedClasses = 0;
  let changedRevisions = 0;
  const seenGuids = new Set();
  for (const name of names) {
    const legacyRef = database.collection('classes').doc(name);
    const snapshotRef = database.collection('classes_snapshots').doc(name);
    const run = async (transaction) => {
      const [legacyDoc, snapshotDoc] = await Promise.all([
        transaction.get(legacyRef),
        transaction.get(snapshotRef),
      ]);
      const snapshotData = snapshotDoc.data();
      if (typeof snapshotData?.renamedTo === 'string') return { changed: false, revisions: 0, guid: '' };
      const historyName = snapshotData?.historyName ?? name;
      if (typeof historyName !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(historyName)) throw new Error(`Invalid history location for ${name}.`);
      const revisionDocs = await transaction.get(database.collection('classes_snapshots').doc(historyName).collection('revisions'));
      const legacyValue = legacyDoc.exists ? legacyDoc.data() : undefined;
      const snapshotValue = snapshotDoc.exists ? snapshotDoc.data()?.value : undefined;
      if (legacyDoc.exists) checkValue(legacyValue, `classes/${name}`);
      if (snapshotDoc.exists) checkValue(snapshotValue, `classes_snapshots/${name}`);
      const existingGuid = snapshotValue?.nonCryptoGuid ?? legacyValue?.nonCryptoGuid;
      if (snapshotValue?.nonCryptoGuid && legacyValue?.nonCryptoGuid && snapshotValue.nonCryptoGuid !== legacyValue.nonCryptoGuid) throw new Error(`Conflicting identifiers for ${name}.`);
      const guid = existingGuid ?? createNonCryptoGuid();
      if (seenGuids.has(guid)) throw new Error(`Duplicate class identifier for ${name}.`);
      const guidRef = database.collection('classes_class_guids').doc(guid);
      const guidDoc = await transaction.get(guidRef);
      if (!existingGuid && guidDoc.exists) throw new Error(`Generated identifier collision for ${name}; retry the script.`);
      for (const revision of revisionDocs.docs) {
        const value = revision.data().value;
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid revision for ${name}.`);
        if (value.nonCryptoGuid && value.nonCryptoGuid !== guid) throw new Error(`Conflicting revision identifier for ${name}.`);
      }
      const legacyChanges = legacyValue ? changesFor(legacyValue, guid) : {};
      const snapshotChanges = snapshotValue ? changesFor(snapshotValue, guid, 'value.') : {};
      const missingRevisions = revisionDocs.docs.filter((revision) => !revision.data().value.nonCryptoGuid);
      const changed = Object.keys(legacyChanges).length > 0 || Object.keys(snapshotChanges).length > 0 || !guidDoc.exists || missingRevisions.length > 0;
      if (apply) {
        if (!guidDoc.exists) transaction.create(guidRef, { allocated: true });
        if (Object.keys(legacyChanges).length) transaction.update(legacyRef, legacyChanges);
        if (Object.keys(snapshotChanges).length) transaction.update(snapshotRef, snapshotChanges);
        for (const revision of missingRevisions) transaction.update(revision.ref, { 'value.nonCryptoGuid': guid });
      }
      return { changed, revisions: missingRevisions.length, guid };
    };
    const result = await database.runTransaction(run);
    if (result.changed) changedClasses += 1;
    if (result.guid) seenGuids.add(result.guid);
    changedRevisions += result.revisions;
  }
  process.stdout.write(`${apply ? 'Updated' : 'Would update'} ${changedClasses} of ${names.length} classes and ${changedRevisions} historical revisions.\n`);
} finally {
  await database.terminate();
}
// LEGACY HANDLING SHOULD BE REMOVED BY 2026/12/01 BY MIGRATING OLD STORAGE TO NEW FORMAT
