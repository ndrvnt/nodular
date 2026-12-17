import { createEntityId } from '@nodular/core'

import type { ContentTypeRegistry } from './registry.js'
import { assertTransition } from './workflow.js'
import type {
  Autosave,
  ContentEntry,
  ContentRevision,
  ContentSnapshot,
  ContentStatus,
  CreateContentInput,
  CreateLocalizationInput,
  LocalizedContent,
  PublicContentSnapshot,
  RestoreRevisionInput,
  SlugRedirect,
  UpdateDraftInput,
} from './types.js'

export class VersionConflictError extends Error {
  public constructor(expected: number, actual: number) {
    super(`Content version conflict: expected ${expected}, actual ${actual}`)
    this.name = 'VersionConflictError'
  }
}

export class ContentNotFoundError extends Error {
  public constructor(message = 'Content not found') {
    super(message)
    this.name = 'ContentNotFoundError'
  }
}

export interface ContentServiceOptions {
  readonly defaultLocale: string
  readonly fallbackLocales?: readonly string[]
}

export interface ContentOperations {
  create(input: CreateContentInput): ContentSnapshot | Promise<ContentSnapshot>
  addLocalization(input: CreateLocalizationInput): ContentSnapshot | Promise<ContentSnapshot>
  get(id: string, locale?: string): ContentSnapshot | Promise<ContentSnapshot>
  list(
    type: string,
    locale?: string,
  ): readonly ContentSnapshot[] | Promise<readonly ContentSnapshot[]>
  listLocalizations(id: string): readonly ContentSnapshot[] | Promise<readonly ContentSnapshot[]>
  listRevisions(
    id: string,
    locale?: string,
  ): readonly ContentRevision[] | Promise<readonly ContentRevision[]>
  updateDraft(input: UpdateDraftInput): ContentSnapshot | Promise<ContentSnapshot>
  autosave(input: UpdateDraftInput): Autosave | Promise<Autosave>
  transition(
    id: string,
    locale: string,
    status: ContentStatus,
    expectedVersion: number,
    scheduledAt?: Date,
  ): ContentSnapshot | Promise<ContentSnapshot>
  restoreRevision(input: RestoreRevisionInput): ContentSnapshot | Promise<ContentSnapshot>
  setHome(id: string, locale: string): ContentSnapshot | Promise<ContentSnapshot>
  getHome(
    type: string,
    locale: string,
  ): ContentSnapshot | undefined | Promise<ContentSnapshot | undefined>
  updateSlug(
    id: string,
    locale: string,
    slug: string,
    expectedVersion: number,
  ): ContentSnapshot | Promise<ContentSnapshot>
  softDelete(
    id: string,
    locale: string,
    expectedVersion: number,
  ): ContentSnapshot | Promise<ContentSnapshot>
  getPublic(
    type: string,
    locale: string,
    slug: string,
  ): PublicContentSnapshot | Promise<PublicContentSnapshot>
  resolveRedirect(
    locale: string,
    slug: string,
  ): SlugRedirect | Promise<SlugRedirect | undefined> | undefined
}

export class InMemoryContentService {
  private readonly entries = new Map<string, ContentEntry>()
  private readonly localizations = new Map<string, LocalizedContent>()
  private readonly revisions = new Map<string, ContentRevision>()
  private readonly autosaves = new Map<string, Autosave>()
  private readonly redirects = new Map<string, SlugRedirect>()

  public constructor(
    private readonly registry: ContentTypeRegistry,
    private readonly options: ContentServiceOptions,
  ) {}

  create(input: CreateContentInput): ContentSnapshot {
    const definition = this.registry.get(input.type)
    if (!definition.localized && input.locale !== this.options.defaultLocale) {
      throw new Error(`Content type ${input.type} does not support localization`)
    }

    this.registry.validateDocument(input.type, input.document)
    this.assertSlugAvailable(input.type, input.locale, input.slug)

    const now = new Date()
    const entry: ContentEntry = {
      id: createEntityId(),
      type: input.type,
      createdAt: now,
      updatedAt: now,
    }
    const localization: LocalizedContent = {
      id: createEntityId(),
      entryId: entry.id,
      locale: input.locale,
      slug: input.slug,
      status: 'draft',
      version: 1,
    }
    const revision: ContentRevision = {
      id: createEntityId(),
      localizationId: localization.id,
      version: 1,
      status: 'draft',
      document: structuredClone(input.document),
      ...(input.actorId ? { createdBy: input.actorId } : {}),
      createdAt: now,
    }

    this.entries.set(entry.id, entry)
    this.localizations.set(localization.id, localization)
    this.revisions.set(revision.id, revision)
    return { entry, localization, revision }
  }

  addLocalization(input: CreateLocalizationInput): ContentSnapshot {
    const entry = this.entries.get(input.entryId)
    if (!entry) throw new ContentNotFoundError()

    const definition = this.registry.get(entry.type)
    if (!definition.localized) {
      throw new Error(`Content type ${entry.type} does not support localization`)
    }

    this.registry.validateDocument(entry.type, input.document)
    this.assertSlugAvailable(entry.type, input.locale, input.slug)

    const now = new Date()
    const localization: LocalizedContent = {
      id: createEntityId(),
      entryId: entry.id,
      locale: input.locale,
      slug: input.slug,
      status: 'draft',
      version: 1,
    }
    const revision: ContentRevision = {
      id: createEntityId(),
      localizationId: localization.id,
      version: 1,
      status: 'draft',
      document: structuredClone(input.document),
      ...(input.actorId ? { createdBy: input.actorId } : {}),
      createdAt: now,
    }

    this.localizations.set(localization.id, localization)
    this.revisions.set(revision.id, revision)
    this.entries.set(entry.id, { ...entry, updatedAt: now })
    return { entry: this.entries.get(entry.id)!, localization, revision }
  }

  get(id: string, locale?: string): ContentSnapshot {
    const entry = this.entries.get(id)
    if (!entry) throw new ContentNotFoundError()

    const localization = [...this.localizations.values()].find(
      (candidate) => candidate.entryId === id && (!locale || candidate.locale === locale),
    )
    if (!localization) throw new ContentNotFoundError('Localized content not found')

    return this.snapshot(entry, localization)
  }

  listLocalizations(id: string): readonly ContentSnapshot[] {
    const entry = this.entries.get(id)
    if (!entry) throw new ContentNotFoundError()

    return [...this.localizations.values()]
      .filter((localization) => localization.entryId === id)
      .sort((left, right) => left.locale.localeCompare(right.locale))
      .map((localization) => this.snapshot(entry, localization))
  }

  listRevisions(id: string, locale?: string): readonly ContentRevision[] {
    const entry = this.entries.get(id)
    if (!entry) throw new ContentNotFoundError()
    const localizationIds = new Set(
      [...this.localizations.values()]
        .filter(
          (localization) =>
            localization.entryId === id && (!locale || localization.locale === locale),
        )
        .map((localization) => localization.id),
    )
    if (localizationIds.size === 0) throw new ContentNotFoundError('Localized content not found')

    return [...this.revisions.values()]
      .filter((revision) => localizationIds.has(revision.localizationId))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
  }

  list(type: string, locale?: string): readonly ContentSnapshot[] {
    this.registry.get(type)
    return [...this.entries.values()]
      .filter((entry) => entry.type === type && !entry.deletedAt)
      .flatMap((entry) => {
        const localizations = [...this.localizations.values()].filter(
          (candidate) => candidate.entryId === entry.id && (!locale || candidate.locale === locale),
        )
        return localizations.map((localization) => this.snapshot(entry, localization))
      })
  }

  updateDraft(input: UpdateDraftInput): ContentSnapshot {
    const current = this.get(input.id, input.locale)
    if (current.localization.version !== input.expectedVersion) {
      throw new VersionConflictError(input.expectedVersion, current.localization.version)
    }

    this.registry.validateDocument(current.entry.type, input.document)
    const now = new Date()
    const revision: ContentRevision = {
      id: createEntityId(),
      localizationId: current.localization.id,
      version: current.localization.version + 1,
      status: 'draft',
      document: structuredClone(input.document),
      ...(input.actorId ? { createdBy: input.actorId } : {}),
      createdAt: now,
    }
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = {
      ...withoutSchedule,
      status: 'draft',
      version: revision.version,
    }

    this.revisions.set(revision.id, revision)
    this.localizations.set(localization.id, localization)
    this.entries.set(current.entry.id, { ...current.entry, updatedAt: now })
    return { entry: this.entries.get(current.entry.id)!, localization, revision }
  }

  autosave(input: UpdateDraftInput): Autosave {
    const current = this.get(input.id, input.locale)
    if (current.localization.version !== input.expectedVersion) {
      throw new VersionConflictError(input.expectedVersion, current.localization.version)
    }

    this.registry.validateDocument(current.entry.type, input.document)
    const autosave: Autosave = {
      localizationId: current.localization.id,
      baseVersion: input.expectedVersion,
      document: structuredClone(input.document),
      updatedAt: new Date(),
      ...(input.actorId ? { updatedBy: input.actorId } : {}),
    }
    this.autosaves.set(current.localization.id, autosave)
    return autosave
  }

  updateSlug(id: string, locale: string, slug: string, expectedVersion: number): ContentSnapshot {
    const current = this.get(id, locale)
    if (current.localization.version !== expectedVersion) {
      throw new VersionConflictError(expectedVersion, current.localization.version)
    }
    if (current.localization.slug === slug) return current

    this.assertSlugAvailable(current.entry.type, locale, slug)
    const now = new Date()
    const nextVersion = current.localization.version + 1
    const revision: ContentRevision = {
      ...current.revision,
      id: createEntityId(),
      version: nextVersion,
      createdAt: now,
    }
    const localization: LocalizedContent = {
      ...current.localization,
      slug,
      version: nextVersion,
      ...(current.localization.status === 'published' ? { publishedRevisionId: revision.id } : {}),
    }
    const redirect: SlugRedirect = {
      id: createEntityId(),
      locale,
      from: current.localization.slug,
      to: slug,
      statusCode: 301,
      createdAt: now,
    }

    this.revisions.set(revision.id, revision)
    this.localizations.set(localization.id, localization)
    this.redirects.set(`${locale}:${redirect.from}`, redirect)
    this.entries.set(current.entry.id, { ...current.entry, updatedAt: now })
    return { entry: this.entries.get(current.entry.id)!, localization, revision }
  }

  resolveRedirect(locale: string, slug: string): SlugRedirect | undefined {
    return this.redirects.get(`${locale}:${slug}`)
  }

  transition(
    id: string,
    locale: string,
    status: ContentStatus,
    expectedVersion: number,
    scheduledAt?: Date,
  ): ContentSnapshot {
    const current = this.get(id, locale)
    if (current.localization.version !== expectedVersion) {
      throw new VersionConflictError(expectedVersion, current.localization.version)
    }

    assertTransition(current.localization.status, status)
    this.assertSchedule(status, scheduledAt)
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = {
      ...withoutSchedule,
      status,
      ...(status === 'scheduled' && scheduledAt ? { scheduledAt } : {}),
      ...(status === 'published' ? { publishedRevisionId: current.revision.id } : {}),
    }
    this.localizations.set(localization.id, localization)
    const entry = { ...current.entry, updatedAt: new Date() }
    this.entries.set(entry.id, entry)
    return { ...current, entry, localization }
  }

  setHome(id: string, locale: string): ContentSnapshot {
    const current = this.get(id, locale)
    if (current.localization.status !== 'published') {
      throw new Error('Only published content can be set as home')
    }

    for (const localization of this.localizations.values()) {
      if (localization.locale === locale && localization.isHome) {
        this.localizations.set(localization.id, { ...localization, isHome: false })
      }
    }

    const localization: LocalizedContent = { ...current.localization, isHome: true }
    this.localizations.set(localization.id, localization)
    return { ...current, localization }
  }

  getHome(type: string, locale: string): ContentSnapshot | undefined {
    this.registry.get(type)
    const locales = [locale, ...(this.options.fallbackLocales ?? []), this.options.defaultLocale]
    for (const candidateLocale of [...new Set(locales)]) {
      const localization = [...this.localizations.values()].find(
        (candidate) =>
          candidate.locale === candidateLocale &&
          candidate.isHome === true &&
          candidate.status === 'published',
      )
      if (!localization) continue
      const entry = this.entries.get(localization.entryId)
      if (!entry || entry.type !== type || entry.deletedAt) continue
      return this.snapshot(entry, localization)
    }
    return undefined
  }

  restoreRevision(input: RestoreRevisionInput): ContentSnapshot {
    const current = this.get(input.id, input.locale)
    if (current.localization.version !== input.expectedVersion) {
      throw new VersionConflictError(input.expectedVersion, current.localization.version)
    }

    const source = this.revisions.get(input.revisionId)
    if (!source || source.localizationId !== current.localization.id) {
      throw new ContentNotFoundError('Revision not found')
    }
    this.registry.validateDocument(current.entry.type, source.document)

    const now = new Date()
    const revision: ContentRevision = {
      id: createEntityId(),
      localizationId: current.localization.id,
      version: current.localization.version + 1,
      status: 'draft',
      document: structuredClone(source.document),
      ...(input.actorId ? { createdBy: input.actorId } : {}),
      createdAt: now,
    }
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = {
      ...withoutSchedule,
      status: 'draft',
      version: revision.version,
    }
    const entry = { ...current.entry, updatedAt: now }
    this.revisions.set(revision.id, revision)
    this.localizations.set(localization.id, localization)
    this.entries.set(entry.id, entry)
    return { entry, localization, revision }
  }

  softDelete(id: string, locale: string, expectedVersion: number): ContentSnapshot {
    const current = this.get(id, locale)
    if (current.localization.version !== expectedVersion) {
      throw new VersionConflictError(expectedVersion, current.localization.version)
    }

    const now = new Date()
    const entry: ContentEntry = { ...current.entry, deletedAt: now, updatedAt: now }
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = { ...withoutSchedule, status: 'archived' }
    this.entries.set(entry.id, entry)
    this.localizations.set(localization.id, localization)
    return { entry, localization, revision: current.revision }
  }

  getPublic(type: string, locale: string, slug: string): PublicContentSnapshot {
    const definition = this.registry.get(type)
    if (!definition.public) throw new ContentNotFoundError()

    const locales = [locale, ...(this.options.fallbackLocales ?? []), this.options.defaultLocale]
    const uniqueLocales = [...new Set(locales)]
    for (const candidateLocale of uniqueLocales) {
      const localization = [...this.localizations.values()].find(
        (candidate) => candidate.locale === candidateLocale && candidate.slug === slug,
      )
      if (!localization || localization.status !== 'published') continue

      const entry = this.entries.get(localization.entryId)
      if (!entry || entry.type !== type) continue
      const revision = localization.publishedRevisionId
        ? this.revisions.get(localization.publishedRevisionId)
        : undefined
      if (!revision) continue

      return {
        entry,
        localization,
        revision,
        requestedLocale: locale,
        resolvedLocale: candidateLocale,
        usedFallback: candidateLocale !== locale,
      }
    }

    throw new ContentNotFoundError()
  }

  private snapshot(entry: ContentEntry, localization: LocalizedContent): ContentSnapshot {
    const revision = [...this.revisions.values()]
      .filter((candidate) => candidate.localizationId === localization.id)
      .sort((left, right) => right.version - left.version)[0]
    if (!revision) throw new ContentNotFoundError('Revision not found')
    return { entry, localization, revision }
  }

  private assertSlugAvailable(type: string, locale: string, slug: string): void {
    const entryIds = new Set(
      [...this.entries.values()].filter((entry) => entry.type === type).map((entry) => entry.id),
    )
    const taken = [...this.localizations.values()].some(
      (localization) =>
        entryIds.has(localization.entryId) &&
        localization.locale === locale &&
        localization.slug === slug,
    )
    if (taken) throw new Error(`Slug already exists: ${locale}/${slug}`)
  }

  private assertSchedule(status: ContentStatus, scheduledAt?: Date): void {
    if (
      status === 'scheduled' &&
      (!scheduledAt ||
        !Number.isFinite(scheduledAt.getTime()) ||
        scheduledAt.getTime() <= Date.now())
    ) {
      throw new Error('Scheduled content requires a future date')
    }
  }
}
