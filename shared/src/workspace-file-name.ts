const WINDOWS_INVALID_FILE_NAME_CHARACTERS: RegExp = /[<>:"/\\|?*\u0000-\u001f\u007f]/u;
const UNICODE_FILE_NAME_CHARACTERS: RegExp = /^[\p{L}\p{N}\p{P}\p{Zs}]+$/u;

export function isSafeWorkspaceFolderName(value: string): boolean {
  return value.length <= 200 && isSafeFileNameSegment(value);
}

export function isSafeWorkspaceRelativePath(value: string): boolean {
  if (value.length > 1024 || value.startsWith("/") || value.endsWith("/")) return false;
  return value.split("/").every(isSafeFileNameSegment);
}

function isSafeFileNameSegment(value: string): boolean {
  return value.length > 0
    && value !== "."
    && value !== ".."
    && !value.includes("..")
    && !value.endsWith(".")
    && !value.endsWith(" ")
    && !WINDOWS_INVALID_FILE_NAME_CHARACTERS.test(value)
    && UNICODE_FILE_NAME_CHARACTERS.test(value);
}
