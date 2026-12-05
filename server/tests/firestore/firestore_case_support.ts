import type { ClassDetails } from '../../dist/memory-repository.js';
import type { ClassUpdate } from '../../dist/class-revision.js';

function classMemberToUpdate(member: ClassDetails['methods'][number]): ClassUpdate['methods'][number] {
  return {
    name: member.name,
    overloads: member.overloads.map((args: ClassDetails['methods'][number]['overloads'][number]): ClassUpdate['methods'][number]['overloads'][number] => ({ args })),
  };
}

export function classDetailsToUpdate(value: ClassDetails): ClassUpdate {
  const update: ClassUpdate = {
    name: value.name,
    component: value.component === '' ? '' : value.component.exposeUnchecked(),
    methods: value.methods.map(classMemberToUpdate),
    relations: value.relations,
  };
  if (value.state) update.state = value.state;
  if (value.usage) update.usage = value.usage;
  if (value.sourceFile) update.sourceFile = value.sourceFile;
  if (value.modifiedAt) update.modifiedAt = value.modifiedAt;
  if (value.aliasType !== undefined) update.aliasType = value.aliasType;
  return update;
}
