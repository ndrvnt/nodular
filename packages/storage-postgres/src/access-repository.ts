import { eq } from 'drizzle-orm'

import type { AccessRepository, Group, Principal, Role } from '@nodular/access'
import { createEntityId } from '@nodular/core'

import { groups, permissions, rolePermissions, roles, userGroups, userRoles } from './schema.js'
import type { NodularDatabase } from './database.js'

export class PostgresAccessRepository implements AccessRepository {
  public constructor(private readonly db: NodularDatabase) {}

  async saveRole(role: Role): Promise<void> {
    await this.db
      .insert(roles)
      .values({ id: role.id, name: role.name })
      .onConflictDoUpdate({
        target: roles.id,
        set: { name: role.name },
      })

    for (const permission of role.permissions) {
      const permissionId = createEntityId()
      await this.db
        .insert(permissions)
        .values({ id: permissionId, name: permission })
        .onConflictDoNothing({ target: permissions.name })
      const [storedPermission] = await this.db
        .select({ id: permissions.id })
        .from(permissions)
        .where(eq(permissions.name, permission))
        .limit(1)
      if (storedPermission) {
        await this.db
          .insert(rolePermissions)
          .values({ roleId: role.id, permissionId: storedPermission.id })
          .onConflictDoNothing()
      }
    }
  }

  async saveGroup(group: Group): Promise<void> {
    await this.db
      .insert(groups)
      .values({ id: group.id, name: group.name })
      .onConflictDoUpdate({
        target: groups.id,
        set: { name: group.name },
      })
  }

  async assignRoleToUser(userId: string, roleId: string): Promise<void> {
    await this.db.insert(userRoles).values({ userId, roleId }).onConflictDoNothing()
  }

  async assignUserToGroup(userId: string, groupId: string): Promise<void> {
    await this.db.insert(userGroups).values({ userId, groupId }).onConflictDoNothing()
  }

  async loadPrincipal(userId: string): Promise<Principal> {
    const directRoles = await this.db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, userId))
    const memberships = await this.db
      .select({ groupId: userGroups.groupId })
      .from(userGroups)
      .where(eq(userGroups.userId, userId))

    return {
      userId,
      roleIds: directRoles.map((role) => role.roleId),
      groupIds: memberships.map((membership) => membership.groupId),
    }
  }
}
