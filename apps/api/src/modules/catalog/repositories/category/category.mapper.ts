import type { CategoryDto } from '@buywise/dtos/catalog';
import type { CategoryHydratedDocument } from './category.schema.js';

export function mapCategoryToDto(doc: CategoryHydratedDocument): CategoryDto {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    slug: doc.slug,
    ...(doc.parentId ? { parentId: doc.parentId.toHexString() } : {}),
    ancestorIds: doc.ancestorIds.map((id) => id.toHexString()),
    depth: doc.depth,
    path: doc.path,
    isLeaf: doc.isLeaf,
    variantOptionKeys: doc.variantOptionKeys,
    defaultComparisonKeys: doc.defaultComparisonKeys,
    sortOrder: doc.sortOrder,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
