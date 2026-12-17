import { eq } from 'drizzle-orm'

import type { UserIdentityResolver } from '@nodular/auth'
import { createEntityId } from '@nodular/core'

import { users } from './schema.js'
import type { NodularDatabase } from './database.js'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Maps legacy email-based sessions to the UUID user identity used by PostgreSQL. */
export class PostgresUserIdentityResolver implements UserIdentityResolver {
  public constructor(private readonly db: NodularDatabase) {}

  async resolve(userId: string): Promise<string> {
    if (uuidPattern.test(userId)) return userId

    const email = userId.trim().toLowerCase()
    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    if (existing) return existing.id

    await this.db
      .insert(users)
      .values({
        id: createEntityId(),
        email,
        status: 'active',
        createdAt: new Date(),
      })
      .onConflictDoNothing({ target: users.email })

    const [created] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    if (!created) throw new Error(`Unable to resolve user identity for ${email}`)
    return created.id
  }
}
