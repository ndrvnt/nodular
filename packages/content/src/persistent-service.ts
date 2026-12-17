import { createEntityId } from '@nodular/core'

import type { ContentTypeRegistry } from './registry.js'
import { assertTransition } from './workflow.js'
import type { ContentStore } from './store.js'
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
import { ContentNotFoundError, VersionConflictError } from './service.js'

export class PersistentContentService {
  public constructor(
    private readonly registry: ContentTypeRegistry,
    private readonly store: ContentStore,
    private readonly options: { defaultLocale: string; fallbackLocales?: readonly string[] },
  ) {}

  async create(input: CreateContentInput): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) => this.createWithStore(input, store))
    }
    return this.createWithStore(input, this.store)
  }

  private async createWithStore(
    input: CreateContentInput,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const definition = this.registry.get(input.type)
    if (!definition.localized && input.locale !== this.options.defaultLocale) {
      throw new Error(`Content type ${input.type} does not support localization`)
    }
    this.registry.validateDocument(input.type, input.document)
    await this.assertSlugAvailable(input.type, input.locale, input.slug, store)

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
    const revision = this.createRevision(localization, input.document, input.actorId, now)

    await store.createEntry(entry)
    await store.createLocalization(localization)
    await store.createRevision(revision)
    return { entry, localization, revision }
  }

  async addLocalization(input: CreateLocalizationInput): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) => this.addLocalizationWithStore(input, store))
    }
    return this.addLocalizationWithStore(input, this.store)
  }

  private async addLocalizationWithStore(
    input: CreateLocalizationInput,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const entry = await store.getEntry(input.entryId)
    if (!entry) throw new ContentNotFoundError()
    if (!this.registry.get(entry.type).localized) {
      throw new Error(`Content type ${entry.type} does not support localization`)
    }
    this.registry.validateDocument(entry.type, input.document)
    await this.assertSlugAvailable(entry.type, input.locale, input.slug, store)

    const now = new Date()
    const localization: LocalizedContent = {
      id: createEntityId(),
      entryId: entry.id,
      locale: input.locale,
      slug: input.slug,
      status: 'draft',
      version: 1,
    }
    const revision = this.createRevision(localization, input.document, input.actorId, now)
    await store.createLocalization(localization)
    await store.createRevision(revision)
    return { entry, localization, revision }
  }

  async get(id: string, locale?: string): Promise<ContentSnapshot> {
    const entry = await this.store.getEntry(id)
    if (!entry) throw new ContentNotFoundError()
    const localization = locale
      ? await this.store.getLocalization(id, locale)
      : (await this.store.listLocalizations(id))[0]
    if (!localization) throw new ContentNotFoundError()
    return this.snapshot(entry, localization, this.store)
  }

  async listLocalizations(id: string): Promise<readonly ContentSnapshot[]> {
    const entry = await this.store.getEntry(id)
    if (!entry) throw new ContentNotFoundError()
    const localizations = await this.store.listLocalizations(id)
    return Promise.all(localizations.map((localization) => this.snapshot(entry, localization)))
  }

  async listRevisions(id: string, locale?: string): Promise<readonly ContentRevision[]> {
    const entry = await this.store.getEntry(id)
    if (!entry) throw new ContentNotFoundError()
    const localizations = await this.store.listLocalizations(id)
    const selected = localizations.filter(
      (localization) => !locale || localization.locale === locale,
    )
    if (selected.length === 0) throw new ContentNotFoundError('Localized content not found')
    const revisions = await Promise.all(
      selected.map((localization) => this.store.listRevisions(localization.id)),
    )
    return revisions
      .flat()
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
  }

  private async getFromStore(
    id: string,
    locale: string,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const entry = await store.getEntry(id)
    const localization = await store.getLocalization(id, locale)
    if (!entry || !localization) throw new ContentNotFoundError()
    return this.snapshot(entry, localization, store)
  }

  async list(type: string, locale?: string): Promise<readonly ContentSnapshot[]> {
    this.registry.get(type)
    const entries = await this.store.listEntries(type)
    const snapshots: ContentSnapshot[] = []
    for (const entry of entries) {
      const localizations = await this.store.listLocalizations(entry.id)
      for (const localization of localizations) {
        if (!locale || localization.locale === locale) {
          snapshots.push(await this.snapshot(entry, localization))
        }
      }
    }
    return snapshots
  }

  async updateDraft(input: UpdateDraftInput): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) => this.updateDraftWithStore(input, store))
    }
    return this.updateDraftWithStore(input, this.store)
  }

  private async updateDraftWithStore(
    input: UpdateDraftInput,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const current = await this.getFromStore(input.id, input.locale, store)
    this.assertVersion(input.expectedVersion, current.localization.version)
    this.registry.validateDocument(current.entry.type, input.document)

    const now = new Date()
    const revision = this.createRevision(
      { ...current.localization, version: current.localization.version + 1 },
      input.document,
      input.actorId,
      now,
    )
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = {
      ...withoutSchedule,
      status: 'draft',
      version: revision.version,
    }
    const entry = { ...current.entry, updatedAt: now }
    await store.createRevision(revision)
    await store.updateLocalization(localization)
    await store.updateEntry(entry)
    return { entry, localization, revision }
  }

  async autosave(input: UpdateDraftInput): Promise<Autosave> {
    const current = await this.get(input.id, input.locale)
    this.assertVersion(input.expectedVersion, current.localization.version)
    this.registry.validateDocument(current.entry.type, input.document)
    const autosave: Autosave = {
      localizationId: current.localization.id,
      baseVersion: input.expectedVersion,
      document: structuredClone(input.document),
      updatedAt: new Date(),
      ...(input.actorId ? { updatedBy: input.actorId } : {}),
    }
    await this.store.saveAutosave(autosave)
    return autosave
  }

  async transition(
    id: string,
    locale: string,
    status: ContentStatus,
    expectedVersion: number,
    scheduledAt?: Date,
  ): Promise<ContentSnapshot> {
    const current = await this.get(id, locale)
    this.assertVersion(expectedVersion, current.localization.version)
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
    await this.store.updateLocalization(localization)
    const entry = { ...current.entry, updatedAt: new Date() }
    await this.store.updateEntry(entry)
    return { ...current, entry, localization }
  }

  async setHome(id: string, locale: string): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) => this.setHomeWithStore(id, locale, store))
    }
    return this.setHomeWithStore(id, locale, this.store)
  }

  private async setHomeWithStore(
    id: string,
    locale: string,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const current = await this.getFromStore(id, locale, store)
    if (current.localization.status !== 'published') {
      throw new Error('Only published content can be set as home')
    }

    await store.setHome(current.localization.id, locale)
    return this.getFromStore(id, locale, store)
  }

  async getHome(type: string, locale: string): Promise<ContentSnapshot | undefined> {
    const locales = [locale, ...(this.options.fallbackLocales ?? []), this.options.defaultLocale]
    for (const candidateLocale of [...new Set(locales)]) {
      const found = await this.store.findHome(type, candidateLocale)
      if (!found || found.localization.status !== 'published') continue
      return this.snapshot(found.entry, found.localization)
    }
    return undefined
  }

  async restoreRevision(input: RestoreRevisionInput): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) => this.restoreRevisionWithStore(input, store))
    }
    return this.restoreRevisionWithStore(input, this.store)
  }

  private async restoreRevisionWithStore(
    input: RestoreRevisionInput,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const current = await this.getFromStore(input.id, input.locale, store)
    this.assertVersion(input.expectedVersion, current.localization.version)
    const source = await store.getRevision(input.revisionId)
    if (!source || source.localizationId !== current.localization.id) {
      throw new ContentNotFoundError('Revision not found')
    }
    this.registry.validateDocument(current.entry.type, source.document)

    const now = new Date()
    const revision = this.createRevision(
      { ...current.localization, status: 'draft', version: current.localization.version + 1 },
      source.document,
      input.actorId,
      now,
    )
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = {
      ...withoutSchedule,
      status: 'draft',
      version: revision.version,
    }
    const entry = { ...current.entry, updatedAt: now }
    await store.createRevision(revision)
    await store.updateLocalization(localization)
    await store.updateEntry(entry)
    return { entry, localization, revision }
  }

  async updateSlug(
    id: string,
    locale: string,
    slug: string,
    expectedVersion: number,
  ): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) =>
        this.updateSlugWithStore(id, locale, slug, expectedVersion, store),
      )
    }
    return this.updateSlugWithStore(id, locale, slug, expectedVersion, this.store)
  }

  private async updateSlugWithStore(
    id: string,
    locale: string,
    slug: string,
    expectedVersion: number,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const current = await this.getFromStore(id, locale, store)
    this.assertVersion(expectedVersion, current.localization.version)
    if (current.localization.slug === slug) return current
    await this.assertSlugAvailable(current.entry.type, locale, slug, store)

    const now = new Date()
    const revision = this.createRevision(
      { ...current.localization, version: current.localization.version + 1 },
      current.revision.document,
      current.revision.createdBy,
      now,
    )
    const localization: LocalizedContent = {
      ...current.localization,
      slug,
      version: revision.version,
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
    await store.createRevision(revision)
    await store.updateLocalization(localization)
    await store.addRedirect(redirect)
    await store.updateEntry({ ...current.entry, updatedAt: now })
    return { entry: { ...current.entry, updatedAt: now }, localization, revision }
  }

  async softDelete(id: string, locale: string, expectedVersion: number): Promise<ContentSnapshot> {
    if (this.store.transaction) {
      return this.store.transaction((store) =>
        this.softDeleteWithStore(id, locale, expectedVersion, store),
      )
    }
    return this.softDeleteWithStore(id, locale, expectedVersion, this.store)
  }

  private async softDeleteWithStore(
    id: string,
    locale: string,
    expectedVersion: number,
    store: ContentStore,
  ): Promise<ContentSnapshot> {
    const current = await this.getFromStore(id, locale, store)
    this.assertVersion(expectedVersion, current.localization.version)
    const now = new Date()
    const entry = { ...current.entry, deletedAt: now, updatedAt: now }
    const withoutSchedule = { ...current.localization }
    delete withoutSchedule.scheduledAt
    const localization: LocalizedContent = { ...withoutSchedule, status: 'archived' }
    await store.updateEntry(entry)
    await store.updateLocalization(localization)
    return { entry, localization, revision: current.revision }
  }

  async getPublic(type: string, locale: string, slug: string): Promise<PublicContentSnapshot> {
    const definition = this.registry.get(type)
    if (!definition.public) throw new ContentNotFoundError()
    const locales = [
      ...new Set([locale, ...(this.options.fallbackLocales ?? []), this.options.defaultLocale]),
    ]

    for (const candidateLocale of locales) {
      const found = await this.store.findLocalizationBySlug(type, candidateLocale, slug)
      if (!found || found.localization.status !== 'published') continue
      const revision = found.localization.publishedRevisionId
        ? await this.store.getRevision(found.localization.publishedRevisionId)
        : undefined
      if (!revision) continue
      return {
        entry: found.entry,
        localization: found.localization,
        revision,
        requestedLocale: locale,
        resolvedLocale: candidateLocale,
        usedFallback: candidateLocale !== locale,
      }
    }
    throw new ContentNotFoundError()
  }

  async resolveRedirect(locale: string, slug: string): Promise<SlugRedirect | undefined> {
    return this.store.findRedirect(locale, slug)
  }

  private async snapshot(
    entry: ContentEntry,
    localization: LocalizedContent,
    store: ContentStore = this.store,
  ): Promise<ContentSnapshot> {
    const revision = await store.latestRevision(localization.id)
    if (!revision) throw new ContentNotFoundError('Revision not found')
    return { entry, localization, revision }
  }

  private createRevision(
    localization: LocalizedContent,
    document: Record<string, unknown>,
    actorId: string | undefined,
    createdAt: Date,
  ): ContentRevision {
    return {
      id: createEntityId(),
      localizationId: localization.id,
      version: localization.version,
      status: localization.status,
      document: structuredClone(document),
      ...(actorId ? { createdBy: actorId } : {}),
      createdAt,
    }
  }

  private async assertSlugAvailable(
    type: string,
    locale: string,
    slug: string,
    store: ContentStore = this.store,
  ): Promise<void> {
    if (await store.findLocalizationBySlug(type, locale, slug)) {
      throw new Error(`Slug already exists: ${locale}/${slug}`)
    }
  }

  private assertVersion(expected: number, actual: number): void {
    if (expected !== actual) throw new VersionConflictError(expected, actual)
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
