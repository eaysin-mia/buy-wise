import type { SpecDefinitionDto } from '@buywise/dtos/catalog';
import type { SpecDefinitionHydratedDocument } from './spec-definition.schema.js';

export function mapSpecDefinitionToDto(
  doc: SpecDefinitionHydratedDocument,
): SpecDefinitionDto {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    label: doc.label,
    group: doc.group,
    categoryId: doc.categoryId ? doc.categoryId.toHexString() : null,
    valueType: doc.valueType,
    unitDimension: doc.unitDimension,
    ...(doc.canonicalUnit ? { canonicalUnit: doc.canonicalUnit } : {}),
    allowedUnits: doc.allowedUnits,
    ...(doc.enumValues ? { enumValues: doc.enumValues } : {}),
    direction: doc.direction,
    isComparable: doc.isComparable,
    isFilterable: doc.isFilterable,
    displayOrder: doc.displayOrder,
    ...(doc.description ? { description: doc.description } : {}),
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
