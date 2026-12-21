import { CollectionStatus } from '../entities/collection.entity.js';

/** Collection statuses that can still receive payments. */
export const ACTIVE_COLLECTION_STATUSES = [
  CollectionStatus.PENDING,
  CollectionStatus.PARTIALLY_PAID,
] as const;
