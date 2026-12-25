import { describe } from 'node:test';
import { registerUploadsMockProjectClassesCase } from './cases/uploads-mock-project-classes.case.ts';
import { registerExceptionUsageCase } from './cases/exception-usage.case.ts';
import { registerDelegateAliasCase } from './cases/delegate-alias.case.ts';
import { registerTypeAliasStatesCase } from './cases/type-alias-states.case.ts';
import { registerKebabModuleComponentCase } from './cases/kebab-module-component.case.ts';
import { registerRuntimeSchemaNodeUnionCase } from './cases/runtime-schema-node-union.case.ts';
import { registerScannerConfigIgnoredFieldsCase } from './cases/scanner-config-ignored-fields.case.ts';
import { registerGenerifiedIdentifiersCase } from './cases/generified-identifiers.case.ts';

describe('scanner class upload', () => {
  registerUploadsMockProjectClassesCase();
  registerExceptionUsageCase();
  registerDelegateAliasCase();
  registerTypeAliasStatesCase();
  registerKebabModuleComponentCase();
  registerRuntimeSchemaNodeUnionCase();
  registerScannerConfigIgnoredFieldsCase();
  registerGenerifiedIdentifiersCase();
});
