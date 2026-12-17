import { AdminApiClient } from '@nodular/admin-sdk'

import { notifySessionExpired } from './session.js'

export const adminApi = new AdminApiClient({ baseUrl: '', onUnauthorized: notifySessionExpired })

export type ContentStatus = 'draft' | 'review' | 'scheduled' | 'published' | 'archived'

export type ContentFieldType =
  | 'text'
  | 'richText'
  | 'number'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multiSelect'
  | 'media'
  | 'relation'
  | 'repeater'
  | 'component'

export interface ContentFieldDefinition {
  readonly name: string
  readonly type: ContentFieldType
  readonly required?: boolean
  readonly localized?: boolean
  readonly options?: readonly string[]
  readonly relation?: {
    readonly targetType: string
    readonly cardinality: 'one' | 'many'
    readonly required?: boolean
    readonly onMissing: 'required' | 'optional' | 'fallback'
  }
}

export interface ContentTypeDefinition {
  readonly name: string
  readonly version: number
  readonly localized: boolean
  readonly public: boolean
  readonly fields: readonly ContentFieldDefinition[]
}

export interface SiteContext {
  readonly defaultLocale: string
  readonly fallbackLocales: readonly string[]
  readonly timezone: string
}

export interface ContentSnapshot {
  readonly entry: {
    readonly id: string
    readonly type: string
    readonly createdAt: string
    readonly updatedAt: string
    readonly deletedAt?: string
  }
  readonly localization: {
    readonly id: string
    readonly entryId: string
    readonly locale: string
    readonly slug: string
    readonly status: ContentStatus
    readonly version: number
    readonly publishedRevisionId?: string
    readonly scheduledAt?: string
    readonly isHome?: boolean
  }
  readonly revision: {
    readonly id: string
    readonly version: number
    readonly status: ContentStatus
    readonly document: Record<string, unknown>
    readonly createdAt: string
  }
}

export interface ContentRevision {
  readonly id: string
  readonly localizationId: string
  readonly version: number
  readonly status: ContentStatus
  readonly document: Record<string, unknown>
  readonly createdBy?: string
  readonly createdAt: string
}

export interface AutosaveSnapshot {
  readonly localizationId: string
  readonly baseVersion: number
  readonly document: Record<string, unknown>
  readonly updatedBy?: string
  readonly updatedAt: string
}

export function contentTypesPath(): string {
  return '/api/admin/v1/content/types'
}

export function siteContextPath(): string {
  return '/api/admin/v1/site/context'
}

export function contentPath(id?: string): string {
  return id ? `/api/admin/v1/content/page/${encodeURIComponent(id)}` : '/api/admin/v1/content/page'
}

export function contentAutosavePath(id: string): string {
  return `${contentPath(id)}/autosave`
}

export function contentSlugPath(id: string): string {
  return `${contentPath(id)}/slug`
}

export function contentTransitionPath(id: string): string {
  return `${contentPath(id)}/transition`
}

export function contentHomePath(id: string): string {
  return `${contentPath(id)}/home`
}

export function contentRestoreRevisionPath(id: string, revisionId: string): string {
  return `${contentPath(id)}/revisions/${encodeURIComponent(revisionId)}/restore`
}

export function contentLocalizationsPath(id: string): string {
  return `${contentPath(id)}/localizations`
}

export function contentRevisionsPath(id: string, locale?: string): string {
  const path = `${contentPath(id)}/revisions`
  return locale ? `${path}?locale=${encodeURIComponent(locale)}` : path
}
