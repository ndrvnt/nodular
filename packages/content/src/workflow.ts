import type { ContentStatus } from './types.js'

const transitions: Record<ContentStatus, readonly ContentStatus[]> = {
  draft: ['review'],
  review: ['draft', 'scheduled', 'published'],
  scheduled: ['draft', 'published'],
  published: ['draft', 'archived'],
  archived: ['draft'],
}

export class WorkflowError extends Error {
  public constructor(from: ContentStatus, to: ContentStatus) {
    super(`Invalid content transition: ${from} → ${to}`)
    this.name = 'WorkflowError'
  }
}

export function assertTransition(from: ContentStatus, to: ContentStatus): void {
  if (!transitions[from].includes(to)) throw new WorkflowError(from, to)
}
