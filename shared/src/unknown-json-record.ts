/**
 * An untrusted JSON object viewed as named properties with unknown values.
 * Narrow every field before relying on its contents.
 */
export interface UnknownJsonRecord {
  readonly [key: string]: unknown;
}
