import { PUBLIC, PublicDisclosure, ValidatedRegex, vv, type VVInfer } from '@untrust/vv/zod';

// Typical values: "src/app.ts", "C:\\src\\app.ts", "/workspace/app.ts"
export class Filepath extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected override regexp(): RegExp { return /^(?:[A-Za-z0-9/\\])[A-Za-z0-9_.\/\\:-]*$/u; }
  protected override validityDescription(): string { return 'Must be a nonempty printable path using slash or backslash separators.'; }
}

// Typical values: "src/app.ts", "C:\\src\\app.ts"
export const vv_SourcePath = vv.val(Filepath);
export type SourcePathT = VVInfer<typeof vv_SourcePath>;

// Typical values: "", "src/app.ts"
export const vv_SourcePathOrEmpty = vv.union([vv.enum(['']), Filepath]);
