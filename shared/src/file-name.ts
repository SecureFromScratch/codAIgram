import { PUBLIC, PublicDisclosure, ValidatedRegex, vv } from '@untrust/vv/zod';

// Typical values: "class-inventory-api", "v4-mini", "app_storage"
export class FileName extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 200, PUBLIC); }

  protected regexp() { return /^[A-Za-z0-9][A-Za-z0-9_.-]*$/u; }
  protected validityDescription() { return 'Must start with an alphanumeric character, followed by letters, digits, underscores, dots, or dashes.'; }
}

export const vv_FileName = vv.val(FileName);
