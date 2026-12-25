import type { ArchitecturalModule } from '../architecture/index';
export type AppStorageKeyT = "editorPercent" | "selectedProject" | "vscodeBridgeWorkspaceUris" | "vscodeBridgeSession";
export type AppStorageReadT = { state: "missing"; } | { state: "present"; value: string; };
// UNTRUST-ALLOW-NULLISH: The browser storage API uses null only for a missing key, while an empty string is a valid stored value; both states must remain distinct so the returned missing/present result preserves the value exactly.
type BrowserStorageReadT = string | null;

const STORAGE_NAMESPACE: string = "codaigram.";

export function readAppStorageValue(key: AppStorageKeyT): AppStorageReadT {
  const storageKey: string = `${STORAGE_NAMESPACE}${key}`;
  const storedText: BrowserStorageReadT = window.localStorage.getItem(storageKey);
  if (typeof storedText !== "string") return { state: "missing" };
  return { state: "present", value: storedText };
}

export function writeAppStorageValue(key: AppStorageKeyT, value: string): void {
  const storageKey: string = `${STORAGE_NAMESPACE}${key}`;
  window.localStorage.setItem(storageKey, value);
}

export function removeAppStorageValue(key: AppStorageKeyT): void {
  const storageKey: string = `${STORAGE_NAMESPACE}${key}`;
  window.localStorage.removeItem(storageKey);
}

export declare abstract class AppStorageModule extends ArchitecturalModule {}
