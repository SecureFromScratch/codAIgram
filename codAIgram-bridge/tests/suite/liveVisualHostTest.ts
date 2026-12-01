import * as path from "node:path";
import Mocha from "mocha";
import { runMocha } from "./runMocha";

export function run(): Promise<void> {
    const mocha: Mocha = new Mocha({ color: true, ui: "tdd", timeout: 190_000 });
    mocha.addFile(path.resolve(__dirname, "liveVisualHost.case.js"));
    return runMocha(mocha, "live visual VS Code host test(s) failed.");
}
