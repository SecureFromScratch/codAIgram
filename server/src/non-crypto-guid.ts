/** Generates a non-cryptographic UUID; it must never be used as a secret or access token. */
export function createNonCryptoGuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character: string) : string => {
    const randomHexDigit: number = Math.floor(Math.random() * 16);
    return (character === 'x' ? randomHexDigit : (randomHexDigit & 3) | 8).toString(16);
  });
}
