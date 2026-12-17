import { v7 as uuidv7 } from 'uuid'

export type EntityId = string & { readonly __entityId: unique symbol }

export function createEntityId(): EntityId {
  return uuidv7() as EntityId
}
