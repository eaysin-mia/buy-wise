import { Types } from 'mongoose';

export function decodeObjectIdCursor(cursor?: string): Types.ObjectId | null {
  if (!cursor) {
    return null;
  }
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    return Types.ObjectId.isValid(decoded) ? new Types.ObjectId(decoded) : null;
  } catch {
    return null;
  }
}

export function encodeObjectIdCursor(id: Types.ObjectId): string {
  return Buffer.from(id.toHexString(), 'utf8').toString('base64url');
}

export function buildCursorPage<TDoc extends { _id: Types.ObjectId }, TDto>(
  docs: TDoc[],
  limit: number,
  mapper: (doc: TDoc) => TDto,
): { items: TDto[]; nextCursor: string | null } {
  const hasMore = docs.length > limit;
  const sliced = hasMore ? docs.slice(0, limit) : docs;
  const last = sliced.at(-1);
  return {
    items: sliced.map(mapper),
    nextCursor: hasMore && last ? encodeObjectIdCursor(last._id) : null,
  };
}
