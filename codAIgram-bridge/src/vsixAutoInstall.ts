import { watch, existsSync, readdirSync, statSync } from "node:fs";
import type { FSWatcher } from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

interface VsixVersion {
    readonly major: number;
    readonly minor: number;
    readonly patch: number;
}

interface VsixCandidate {
    readonly filepath: string;
    readonly fingerprint: string;
    readonly version: VsixVersion;
}

type InstallStateT = "idle" | "installing";

const INSTALL_FINGERPRINT_KEY: string = "codaigramBridge.vsixInstallFingerprint";
const VERSIONED_VSIX_FILENAME: RegExp = /^codaigram-bridge-(\d+)\.(\d+)\.(\d+)\.vsix$/u;
const QUIET_PERIOD_MS: number = 750;

export class VsixAutoInstallWatcher implements vscode.Disposable {
    readonly #context: vscode.ExtensionContext;
    readonly #directory: string;
    readonly #output: vscode.OutputChannel;
    // The watcher can be unavailable when the configured folder is missing or the host denies watch access; preserve that startup condition explicitly.
    readonly #watcher: Result<FSWatcher, string>;
    // No scan timer exists before the first schedule; a Result keeps this lifecycle state visible without treating it as application data.
    #debounceTimer: Result<NodeJS.Timeout, string> = err("VSIX scan is not scheduled");
    #installState: InstallStateT = "idle";

    constructor(context: vscode.ExtensionContext, directory: string, output: vscode.OutputChannel) {
        this.#context = context;
        this.#directory = path.resolve(directory);
        this.#output = output;
        this.#watcher = this.#watchDirectory();
        this.#scheduleScan();
    }

    dispose(): void {
        if (this.#debounceTimer.isOk()) clearTimeout(this.#debounceTimer.value);
        if (this.#watcher.isOk()) this.#watcher.value.close();
    }

    #watchDirectory(): Result<FSWatcher, string> {
        if (!existsSync(this.#directory)) {
            this.#output.appendLine(`VSIX auto-install directory does not exist: ${this.#directory}`);
            return err(`Directory does not exist: ${this.#directory}`);
        }
        try {
            return ok(watch(this.#directory, this.#handleDirectoryChange.bind(this)));
        } catch (error: unknown) {
            console.error("VSIX auto-install could not watch its configured directory.", { directory: this.#directory, error });
            this.#output.appendLine(`VSIX auto-install could not watch ${this.#directory}: ${String(error)}`);
            return err(`Could not watch directory: ${this.#directory}`);
        }
    }

    // UNTRUST-ALLOW-NULLISH: Node documents a null filename when a filesystem event cannot identify one; scanning the watched directory remains safe and discovers the artifact without trusting that missing name.
    #handleDirectoryChange(_eventType: string, filename: string | Buffer | null): void {
        // UNTRUST-ALLOW-NULLISH: The null branch is a documented fs.watch platform result and intentionally triggers a full scan instead of dropping a possible completed VSIX event.
        if (filename !== null && !VERSIONED_VSIX_FILENAME.test(filename.toString())) return;
        this.#scheduleScan();
    }

    #scheduleScan(): void {
        if (this.#debounceTimer.isOk()) clearTimeout(this.#debounceTimer.value);
        this.#debounceTimer = ok(setTimeout(this.#installNewestAvailable.bind(this), QUIET_PERIOD_MS));
    }

    async #installNewestAvailable(): Promise<void> {
        if (this.#installState === "installing") return;
        const candidateResult: Result<VsixCandidate, string> = this.#newestCandidate();
        if (candidateResult.isErr()) return;
        const candidate: VsixCandidate = candidateResult.value;
        if (!this.#isNewerThanRunningExtension(candidate.version)) return;
        const priorFingerprint: string = this.#context.globalState.get<string>(INSTALL_FINGERPRINT_KEY, "");
        if (candidate.fingerprint === priorFingerprint) return;

        this.#installState = "installing";
        try {
            this.#output.appendLine(`Installing newer CodAIgram Bridge VSIX ${path.basename(candidate.filepath)} through VS Code.`);
            await vscode.commands.executeCommand("workbench.extensions.installExtension", vscode.Uri.file(candidate.filepath));
            await this.#context.globalState.update(INSTALL_FINGERPRINT_KEY, candidate.fingerprint);
            this.#output.appendLine("VS Code accepted the CodAIgram Bridge VSIX installation request; VS Code will request a restart if needed.");
        } catch (error: unknown) {
            console.error("VS Code rejected the CodAIgram Bridge VSIX installation request.", { filepath: candidate.filepath, error });
            this.#output.appendLine(`VS Code could not install ${path.basename(candidate.filepath)}: ${String(error)}`);
        } finally {
            this.#installState = "idle";
        }
    }

    #newestCandidate(): Result<VsixCandidate, string> {
        let files: readonly string[];
        try {
            files = readdirSync(this.#directory);
        } catch (error: unknown) {
            console.error("VSIX auto-install could not read its configured directory.", { directory: this.#directory, error });
            this.#output.appendLine(`VSIX auto-install could not read ${this.#directory}: ${String(error)}`);
            return err(`Could not read directory: ${this.#directory}`);
        }
        const candidates: VsixCandidate[] = [];
        for (let index: number = 0; index < files.length; index += 1) {
            const filename: string = files[index];
            const versionResult: Result<VsixVersion, string> = this.#versionFromFilename(filename);
            if (versionResult.isErr()) continue;
            const version: VsixVersion = versionResult.value;
            const filepath: string = path.join(this.#directory, filename);
            try {
                const stats: ReturnType<typeof statSync> = statSync(filepath);
                if (!stats.isFile()) continue;
                candidates.push({
                  filepath,
                  fingerprint: `${filepath}:${stats.size}:${stats.mtimeMs}`,
                  version,
                });
            } catch (error: unknown) {
                console.error("VSIX auto-install could not inspect a candidate package.", { filepath, error });
                this.#output.appendLine(`VSIX auto-install could not inspect ${filepath}: ${String(error)}`);
            }
        }
        candidates.sort((left: VsixCandidate, right: VsixCandidate): number => this.#compareVersions(right.version, left.version));
        // UNTRUST-ALLOW-NULLISH: Indexing the sorted candidate list has no entry when the watched directory contains no versioned VSIX; absence means there is nothing to install.
        const newestCandidate: VsixCandidate | undefined = candidates[0];
        // UNTRUST-ALLOW-NULLISH: An empty candidate set is normal before packaging or when every artifact is older than the active extension.
        if (!newestCandidate) return err("No versioned VSIX package is available");
        return ok(newestCandidate);
    }

    #versionFromFilename(filename: string): Result<VsixVersion, string> {
        // UNTRUST-ALLOW-NULLISH: RegExp.match returns null for unrelated directory entries; rejecting those names is the expected filter behavior, not a recoverable install failure.
        const match: RegExpMatchArray | null = filename.match(VERSIONED_VSIX_FILENAME);
        // UNTRUST-ALLOW-NULLISH: A missing regex match means this directory entry is not a versioned CodAIgram Bridge artifact and should be skipped.
        if (!match) return err("Filename is not a versioned CodAIgram Bridge VSIX");
        const version: VsixVersion = {
          major: Number(match[1]),
          minor: Number(match[2]),
          patch: Number(match[3]),
        };
        if (![version.major, version.minor, version.patch].every(Number.isSafeInteger)) return err("VSIX filename contains an invalid version");
        return ok(version);
    }

    #isNewerThanRunningExtension(candidate: VsixVersion): boolean {
        const installedVersionText: string = String(this.#context.extension.packageJSON.version);
        const installedVersion: Result<VsixVersion, string> = this.#versionFromPackageVersion(installedVersionText);
        return installedVersion.isOk() && this.#compareVersions(candidate, installedVersion.value) > 0;
    }

    #versionFromPackageVersion(versionText: string): Result<VsixVersion, string> {
        // UNTRUST-ALLOW-NULLISH: RegExp.match returns null for malformed extension metadata; declining auto-install is safer than guessing the running version.
        const match: RegExpMatchArray | null = versionText.match(/^(\d+)\.(\d+)\.(\d+)$/u);
        // UNTRUST-ALLOW-NULLISH: A missing match means the running extension version is malformed, so no candidate can be proven newer.
        if (!match) return err("Running extension version is invalid");
        const version: VsixVersion = {
          major: Number(match[1]),
          minor: Number(match[2]),
          patch: Number(match[3]),
        };
        if (![version.major, version.minor, version.patch].every(Number.isSafeInteger)) return err("Running extension version is invalid");
        return ok(version);
    }

    #compareVersions(left: VsixVersion, right: VsixVersion): number {
        if (left.major !== right.major) return left.major - right.major;
        if (left.minor !== right.minor) return left.minor - right.minor;
        return left.patch - right.patch;
    }
}
