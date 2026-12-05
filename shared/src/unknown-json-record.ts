/**
 * An object with arbitrary string keys whose values have not been validated.
 * Use it only while narrowing data received from an untrusted JSON boundary.
 */
export type UnknownJsonRecord = Readonly<Record<string, unknown>>;
