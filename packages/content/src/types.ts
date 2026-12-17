import type { TSchema } from '@sinclair/typebox'

export const contentStatuses = ['draft', 'review', 'scheduled', 'published', 'archived'] as const

export type ContentStatus = (typeof contentStatuses)[number]

export type FieldType =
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

export interface FieldDefinition {
  readonly name: string
  readonly type: FieldType
  readonly required?: boolean
  readonly localized?: boolean
  readonly options?: readonly string[]
  readonly schema?: TSchema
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
  readonly fields: readonly FieldDefinition[]
}

export interface ContentEntry {
  readonly id: string
  readonly type: string
  readonly createdAt: Date
  readonly updatedAt: Date
  readonly deletedAt?: Date
}

export interface LocalizedContent {
  readonly id: string
  readonly entryId: string
  readonly locale: string
  readonly slug: string
  readonly status: ContentStatus
  readonly version: number
  readonly publishedRevisionId?: string
  readonly scheduledAt?: Date
  readonly isHome?: boolean
}

export interface ContentRevision {
  readonly id: string
  readonly localizationId: string
  readonly version: number
  readonly status: ContentStatus
  readonly document: Record<string, unknown>
  readonly createdBy?: string
  readonly createdAt: Date
}

export interface Autosave {
  readonly localizationId: string
  readonly baseVersion: number
  readonly document: Record<string, unknown>
  readonly updatedAt: Date
  readonly updatedBy?: string
}

export interface ContentSnapshot {
  readonly entry: ContentEntry
  readonly localization: LocalizedContent
  readonly revision: ContentRevision
}

export interface PublicContentSnapshot extends ContentSnapshot {
  readonly requestedLocale: string
  readonly resolvedLocale: string
  readonly usedFallback: boolean
}

export interface CreateContentInput {
  readonly type: string
  readonly locale: string
  readonly slug: string
  readonly document: Record<string, unknown>
  readonly actorId?: string
}

export interface CreateLocalizationInput {
  readonly entryId: string
  readonly locale: string
  readonly slug: string
  readonly document: Record<string, unknown>
  readonly actorId?: string
}

export interface UpdateDraftInput {
  readonly id: string
  readonly locale: string
  readonly document: Record<string, unknown>
  readonly expectedVersion: number
  readonly actorId?: string
}

export interface RestoreRevisionInput {
  readonly id: string
  readonly locale: string
  readonly revisionId: string
  readonly expectedVersion: number
  readonly actorId?: string
}

export interface SlugRedirect {
  readonly id: string
  readonly locale: string
  readonly from: string
  readonly to: string
  readonly statusCode: 301
  readonly createdAt: Date
}

export interface TaxonomyDefinition {
  readonly name: string
  readonly label: string
  readonly localized: boolean
}

export interface TaxonomyTerm {
  readonly id: string
  readonly taxonomy: string
  readonly slug: string
  readonly label: string
  readonly parentId?: string
}
