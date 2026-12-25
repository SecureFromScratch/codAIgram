import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { err, ok, Result, ResultAsync } from "neverthrow";

export type CodexExecutableKindT = "native" | "command_script";

export interface CodexExecutable {
    readonly path: string;
    readonly kind: CodexExecutableKindT;
}
export type CodexDiscoveryErrorT = "invalid_path" | "not_found";
export type DiscoveryPlatformT = "windows" | "posix";
export type ExecutableProbeT = (candidate: string, requireExecutePermission: boolean) => Promise<boolean>;

export async function probeExecutable(candidate: string, requireExecutePermission: boolean): Promise<boolean> {
    const status: Result<Stats, string> = await ResultAsync.fromPromise(fs.stat(candidate), (): string => "not a file");
    if (status.isErr() || !status.value.isFile()) return false;
    if (!requireExecutePermission) return true;
    const access: Result<void, string> = await ResultAsync.fromPromise(fs.access(candidate, fs.constants.X_OK), (): string => "not executable");
    return access.isOk();
}

export async function discoverCodexInPath(pathValue: string, platform: DiscoveryPlatformT, pathExtensions: string, probe: ExecutableProbeT, additionalDirectories: readonly string[] = []): Promise<Result<CodexExecutable, CodexDiscoveryErrorT>> {
    const windows: boolean = platform === "windows";
    const directories: string[] = [...pathValue.split(windows ? ";" : ":"), ...additionalDirectories].filter((directory: string): boolean => isValidSearchDirectory(directory, windows));
    if (directories.length === 0) return err("invalid_path");
    const extensions: string[] = windows ? (pathExtensions || ".EXE;.COM;.CMD;.BAT").split(";").map((extension: string): string => extension.toUpperCase()).filter((extension: string): boolean => [".EXE", ".COM", ".CMD", ".BAT"].includes(extension)) : [""];
    for (let index: number = 0; index < directories.length; index += 1) {
        for (let suffixIndex: number = 0; suffixIndex < extensions.length; suffixIndex += 1) {
            const extension: string = extensions[suffixIndex];
            const candidate: string = (windows ? path.win32 : path.posix).join(directories[index], `codex${extension}`);
            if (await probe(candidate, !windows)) {
                const kind: CodexExecutableKindT = extension === ".CMD" || extension === ".BAT" ? "command_script" : "native";
                return ok({ path: candidate, kind });
            }
        }
    }
    return err("not_found");
}

function isValidSearchDirectory(directory: string, windows: boolean): boolean {
    if (windows) return /^(?:[a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/u.test(directory);
    return path.posix.isAbsolute(directory);
}

export async function discoverCodexExecutable(additionalDirectories: readonly string[] = []): Promise<Result<CodexExecutable, CodexDiscoveryErrorT>> {
    const platform: DiscoveryPlatformT = process.platform === "win32" ? "windows" : "posix";
    return discoverCodexInPath(process.env.PATH ?? "", platform, process.env.PATHEXT ?? "", probeExecutable, additionalDirectories);
}
