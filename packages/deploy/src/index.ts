export interface DeployResource {
  readonly id: string
  readonly version: number
  readonly payload: unknown
}

export interface DeployPackage {
  readonly formatVersion: 1
  readonly id: string
  readonly createdAt: string
  readonly resources: readonly DeployResource[]
  readonly plugins: readonly { readonly name: string; readonly version: string }[]
}

export interface DeployConflict {
  readonly resourceId: string
  readonly localVersion: number
  readonly incomingVersion: number
}

export class DeploymentPlanner {
  dryRun(
    incoming: DeployPackage,
    local: ReadonlyMap<string, DeployResource>,
  ): {
    readonly conflicts: readonly DeployConflict[]
    readonly applicable: readonly DeployResource[]
  } {
    const conflicts: DeployConflict[] = []
    const applicable: DeployResource[] = []
    for (const resource of incoming.resources) {
      const current = local.get(resource.id)
      if (current && current.version !== resource.version - 1) {
        conflicts.push({
          resourceId: resource.id,
          localVersion: current.version,
          incomingVersion: resource.version,
        })
      } else {
        applicable.push(resource)
      }
    }
    return { conflicts, applicable }
  }
}
