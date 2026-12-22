import { describe } from 'vitest';
import { registerInitialDiagramCase } from './cases/fixture---initial-diagram.case';
import { registerMulticlassCase } from './cases/fixture---multiclass.case';
import { registerOwnershipCase } from './cases/fixture---ownership.case';
import { registerRejectIncompleteCase } from './cases/fixture---reject-incomplete.case';
import { registerRejectMethodCase } from './cases/fixture---reject-method.case';
import { registerRejectSeparatorCase } from './cases/fixture---reject-separator.case';
import { registerRejectUnknownCase } from './cases/fixture---reject-unknown.case';
import { registerSemanticUpdateCase } from './cases/fixture---semantic-update.case';
import { registerValidMultilineCase } from './cases/fixture---valid-multiline.case';

describe('diagram projection', () => {
  registerMulticlassCase();
  registerInitialDiagramCase();
  registerSemanticUpdateCase();
  registerValidMultilineCase();
  registerRejectSeparatorCase();
  registerRejectMethodCase();
  registerRejectIncompleteCase();
  registerRejectUnknownCase();
  registerOwnershipCase();
});
