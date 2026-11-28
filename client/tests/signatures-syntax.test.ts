import { describe } from 'vitest';
import { registerSignatureSyntaxCase } from './signatures/cases/signature-syntax.case';

describe('signature formatter source', () => {
  registerSignatureSyntaxCase();
});
