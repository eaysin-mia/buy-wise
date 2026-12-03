import type { HydratedDocument, Require_id } from 'mongoose';

/**
 * Union of a hydrated Mongoose document and a `.lean()` plain document,
 * allowing repository mappers to map both writes and lean reads without casts.
 */
export type MappableDocument<T> = Require_id<T> | HydratedDocument<T>;
