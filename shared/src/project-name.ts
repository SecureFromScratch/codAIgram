import { PUBLIC, PublicDisclosure, ValidatedRegex } from '@untrust/vv/zod';

// Typical values: "codaigram", "customer_workspace"
export class ProjectName extends ValidatedRegex<PublicDisclosure> {
  public constructor(raw: string) { super(raw, 1, 200, PUBLIC); }

  protected regexp() { return /^[A-Za-z0-9][A-Za-z0-9_-]*$/; }
  protected validityDescription() { return 'Must start with an alphanumeric character, followed by letters, digits, underscores, or dashes.'; }
}
