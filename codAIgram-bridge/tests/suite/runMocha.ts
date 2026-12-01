import Mocha from "mocha";

export function runMocha(mocha: Mocha, failureMessage: string): Promise<void> {
    return new Promise<void>(function awaitMocha(resolve: () => void, reject: (reason?: unknown) => void): void {
        function finishRun(failures: number): void {
            if (failures === 0) {
                resolve();
                return;
            }
            reject(new Error(`${failures} ${failureMessage}`));
        }
        mocha.run(finishRun);
    });
}
