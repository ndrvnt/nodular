export type AccessPermission = string

export interface Role {
  readonly id: string
  readonly name: string
  readonly permissions: readonly AccessPermission[]
}

export interface Group {
  readonly id: string
  readonly name: string
  readonly roleIds: readonly string[]
}

export interface Principal {
  readonly userId: string
  readonly roleIds: readonly string[]
  readonly groupIds: readonly string[]
  readonly locales?: readonly string[]
  readonly contentTypes?: readonly string[]
}

export interface AccessScope {
  readonly permission: AccessPermission
  readonly locale?: string
  readonly contentType?: string
  readonly field?: string
}

export interface AccessRepository {
  saveRole(role: Role): Promise<void>
  saveGroup(group: Group): Promise<void>
  assignRoleToUser(userId: string, roleId: string): Promise<void>
  assignUserToGroup(userId: string, groupId: string): Promise<void>
  loadPrincipal(userId: string): Promise<Principal>
}

export class AuthorizationEngine {
  public constructor(
    private readonly roles: ReadonlyMap<string, Role>,
    private readonly groups: ReadonlyMap<string, Group>,
  ) {}

  can(principal: Principal, scope: AccessScope): boolean {
    if (principal.locales && scope.locale && !principal.locales.includes(scope.locale)) {
      return false
    }
    if (
      principal.contentTypes &&
      scope.contentType &&
      !principal.contentTypes.includes(scope.contentType)
    ) {
      return false
    }

    const roleIds = new Set(principal.roleIds)
    for (const groupId of principal.groupIds) {
      const group = this.groups.get(groupId)
      for (const roleId of group?.roleIds ?? []) roleIds.add(roleId)
    }

    return [...roleIds]
      .map((roleId) => this.roles.get(roleId))
      .filter((role): role is Role => Boolean(role))
      .some((role) => role.permissions.some((permission) => matches(permission, scope.permission)))
  }
}

function matches(granted: string, requested: string): boolean {
  if (granted === '*' || granted === requested) return true
  if (granted.endsWith(':*')) return requested.startsWith(`${granted.slice(0, -2)}:`)
  return false
}
