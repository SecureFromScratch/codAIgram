import { PUBLIC, PublicDisclosure, ValidatedRegex } from '@untrust/vv/zod';

// Typical values: "api-test", "scanner-os-user", "assistant"
export class ActorName extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected regexp() { return /^[A-Za-z][A-Za-z0-9_-]*$/; }
  protected validityDescription() { return 'Must start with a letter and contain only letters, digits, underscores, and dashes.'; }
}
