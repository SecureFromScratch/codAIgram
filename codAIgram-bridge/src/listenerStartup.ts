import type { AddressInfo } from "node:net";
import type * as http from "node:http";

const host: string = "127.0.0.1";
// UNTRUST-ALLOW-NULLISH: Node's address API returns null before binding and a string for IPC; this listener startup needs to reject both states before resolving a TCP address.
type HttpServerAddressT = AddressInfo | string | null;

export function startLoopbackListener(server: http.Server): Promise<AddressInfo> {
    return new Promise((resolve, reject) => new LoopbackListenerStart(server, resolve, reject).start());
}

class LoopbackListenerStart {
    readonly #server: http.Server;
    readonly #resolve: (address: AddressInfo) => void;
    readonly #reject: (error: Error) => void;
    readonly #onError: (error: Error) => void;
    readonly #onListening: () => void;

    public constructor(server: http.Server, resolve: (address: AddressInfo) => void, reject: (error: Error) => void) {
        this.#server = server;
        this.#resolve = resolve;
        this.#reject = reject;
        this.#onError = this.onError.bind(this);
        this.#onListening = this.onListening.bind(this);
    }

    public start(): void {
        this.#server.once("error", this.#onError);
        this.#server.once("listening", this.#onListening);
        this.#server.listen(0, host);
    }

    private onError(error: Error): void {
        this.#server.removeListener("listening", this.#onListening);
        this.#server.removeListener("error", this.#onError);
        this.#reject(new Error(`The CodAIgram Bridge listener failed to start: ${error.message}`));
    }

    private onListening(): void {
        this.#server.removeListener("error", this.#onError);
        const address: HttpServerAddressT = this.#server.address();
        if (!address || typeof address === "string" || address.address !== host ||
            !Number.isInteger(address.port) || address.port < 1 || address.port > 65_535) {
            this.#reject(new Error("The CodAIgram Bridge listener returned an invalid listening address."));
            return;
        }
        this.#resolve(address);
    }
}
