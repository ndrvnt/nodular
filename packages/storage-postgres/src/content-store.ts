import { and, asc, desc, eq, isNull } from 'drizzle-orm'

import type {
  Autosave,
  ContentEntry,
  ContentRevision,
  ContentStore,
  LocalizedContent,
  SlugRedirect,
} from '@nodular/content'

import {
  contentAutosaves,
  contentEntries,
  contentLocalizations,
  contentRevisions,
  slugRedirects,
} from './schema.js'
import type { NodularDatabase } from './database.js'

export class PostgresContentStore implements ContentStore {
  public constructor(private readonly db: NodularDatabase) {}

  async transaction<T>(work: (store: ContentStore) => Promise<T>): Promise<T> {
    return this.db.transaction(async (transaction) => {
      const scopedStore = new PostgresContentStore(transaction as unknown as NodularDatabase)
      return work(scopedStore)
    })
  }

  async createEntry(entry: ContentEntry): Promise<void> {
    await this.db.insert(contentEntries).values({
      id: entry.id,
      type: entry.type,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      ...(entry.deletedAt ? { deletedAt: entry.deletedAt } : {}),
    })
  }

  async getEntry(id: string): Promise<ContentEntry | undefined> {
    const [row] = await this.db
      .select()
      .from(contentEntries)
      .where(eq(contentEntries.id, id))
      .limit(1)
    return row ? this.toEntry(row) : undefined
  }

  async listEntries(type: string): Promise<readonly ContentEntry[]> {
    const rows = await this.db
      .select()
      .from(contentEntries)
      .where(and(eq(contentEntries.type, type), isNull(contentEntries.deletedAt)))
    return rows.map((row) => this.toEntry(row))
  }

  async updateEntry(entry: ContentEntry): Promise<void> {
    await this.db
      .update(contentEntries)
      .set({
        updatedAt: entry.updatedAt,
        ...(entry.deletedAt ? { deletedAt: entry.deletedAt } : {}),
      })
      .where(eq(contentEntries.id, entry.id))
  }

  async createLocalization(localization: LocalizedContent): Promise<void> {
    await this.db.insert(contentLocalizations).values({
      id: localization.id,
      contentId: localization.entryId,
      locale: localization.locale,
      slug: localization.slug,
      status: localization.status,
      version: localization.version,
      ...(localization.publishedRevisionId
        ? { currentRevisionId: localization.publishedRevisionId }
        : {}),
      ...(localization.scheduledAt ? { scheduledAt: localization.scheduledAt } : {}),
      isHome: localization.isHome ?? false,
    })
  }

  async getLocalization(entryId: string, locale: string): Promise<LocalizedContent | undefined> {
    const [row] = await this.db
      .select()
      .from(contentLocalizations)
      .where(
        and(eq(contentLocalizations.contentId, entryId), eq(contentLocalizations.locale, locale)),
      )
      .limit(1)
    return row ? this.toLocalization(row) : undefined
  }

  async listLocalizations(entryId: string): Promise<readonly LocalizedContent[]> {
    const rows = await this.db
      .select()
      .from(contentLocalizations)
      .where(eq(contentLocalizations.contentId, entryId))
    return rows.map((row) => this.toLocalization(row))
  }

  async findLocalizationBySlug(
    type: string,
    locale: string,
    slug: string,
  ): Promise<{ entry: ContentEntry; localization: LocalizedContent } | undefined> {
    const [row] = await this.db
      .select({ entry: contentEntries, localization: contentLocalizations })
      .from(contentLocalizations)
      .innerJoin(contentEntries, eq(contentEntries.id, contentLocalizations.contentId))
      .where(
        and(
          eq(contentEntries.type, type),
          isNull(contentEntries.deletedAt),
          eq(contentLocalizations.locale, locale),
          eq(contentLocalizations.slug, slug),
        ),
      )
      .limit(1)

    return row
      ? { entry: this.toEntry(row.entry), localization: this.toLocalization(row.localization) }
      : undefined
  }

  async setHome(localizationId: string, locale: string): Promise<void> {
    await this.db
      .update(contentLocalizations)
      .set({ isHome: false })
      .where(and(eq(contentLocalizations.locale, locale), eq(contentLocalizations.isHome, true)))
    await this.db
      .update(contentLocalizations)
      .set({ isHome: true })
      .where(
        and(eq(contentLocalizations.id, localizationId), eq(contentLocalizations.locale, locale)),
      )
  }

  async findHome(
    type: string,
    locale: string,
  ): Promise<{ entry: ContentEntry; localization: LocalizedContent } | undefined> {
    const [row] = await this.db
      .select({ entry: contentEntries, localization: contentLocalizations })
      .from(contentLocalizations)
      .innerJoin(contentEntries, eq(contentEntries.id, contentLocalizations.contentId))
      .where(
        and(
          eq(contentEntries.type, type),
          isNull(contentEntries.deletedAt),
          eq(contentLocalizations.locale, locale),
          eq(contentLocalizations.isHome, true),
        ),
      )
      .limit(1)

    return row
      ? { entry: this.toEntry(row.entry), localization: this.toLocalization(row.localization) }
      : undefined
  }

  async updateLocalization(localization: LocalizedContent): Promise<void> {
    await this.db
      .update(contentLocalizations)
      .set({
        slug: localization.slug,
        status: localization.status,
        version: localization.version,
        scheduledAt: localization.scheduledAt ?? null,
        isHome: localization.isHome ?? false,
        ...(localization.publishedRevisionId
          ? { currentRevisionId: localization.publishedRevisionId }
          : {}),
      })
      .where(eq(contentLocalizations.id, localization.id))
  }

  async createRevision(revision: ContentRevision): Promise<void> {
    await this.db.insert(contentRevisions).values({
      id: revision.id,
      localizationId: revision.localizationId,
      version: revision.version,
      status: revision.status,
      document: revision.document,
      ...(revision.createdBy ? { createdBy: revision.createdBy } : {}),
      createdAt: revision.createdAt,
    })
  }

  async getRevision(id: string): Promise<ContentRevision | undefined> {
    const [row] = await this.db
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.id, id))
      .limit(1)
    return row ? this.toRevision(row) : undefined
  }

  async latestRevision(localizationId: string): Promise<ContentRevision | undefined> {
    const [row] = await this.db
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.localizationId, localizationId))
      .orderBy(desc(contentRevisions.version))
      .limit(1)
    return row ? this.toRevision(row) : undefined
  }

  async listRevisions(localizationId: string): Promise<readonly ContentRevision[]> {
    const rows = await this.db
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.localizationId, localizationId))
      .orderBy(desc(contentRevisions.version))
    return rows.map((row) => this.toRevision(row))
  }

  async saveAutosave(autosave: Autosave): Promise<void> {
    await this.db
      .insert(contentAutosaves)
      .values({
        localizationId: autosave.localizationId,
        baseVersion: autosave.baseVersion,
        document: autosave.document,
        ...(autosave.updatedBy ? { updatedBy: autosave.updatedBy } : {}),
        updatedAt: autosave.updatedAt,
      })
      .onConflictDoUpdate({
        target: contentAutosaves.localizationId,
        set: {
          baseVersion: autosave.baseVersion,
          document: autosave.document,
          ...(autosave.updatedBy ? { updatedBy: autosave.updatedBy } : {}),
          updatedAt: autosave.updatedAt,
        },
      })
  }

  async addRedirect(redirect: SlugRedirect): Promise<void> {
    await this.db.insert(slugRedirects).values({
      id: redirect.id,
      locale: redirect.locale,
      fromSlug: redirect.from,
      toSlug: redirect.to,
      statusCode: redirect.statusCode,
      createdAt: redirect.createdAt,
    })
  }

  async findRedirect(locale: string, slug: string): Promise<SlugRedirect | undefined> {
    const [row] = await this.db
      .select()
      .from(slugRedirects)
      .where(and(eq(slugRedirects.locale, locale), eq(slugRedirects.fromSlug, slug)))
      .orderBy(asc(slugRedirects.createdAt))
      .limit(1)
    return row
      ? {
          id: row.id,
          locale: row.locale,
          from: row.fromSlug,
          to: row.toSlug,
          statusCode: 301,
          createdAt: row.createdAt,
        }
      : undefined
  }

  private toEntry(row: typeof contentEntries.$inferSelect): ContentEntry {
    return {
      id: row.id,
      type: row.type,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      ...(row.deletedAt ? { deletedAt: row.deletedAt } : {}),
    }
  }

  private toLocalization(row: typeof contentLocalizations.$inferSelect): LocalizedContent {
    return {
      id: row.id,
      entryId: row.contentId,
      locale: row.locale,
      slug: row.slug,
      status: row.status as LocalizedContent['status'],
      version: row.version,
      ...(row.scheduledAt ? { scheduledAt: row.scheduledAt } : {}),
      ...(row.isHome ? { isHome: true } : {}),
      ...(row.currentRevisionId ? { publishedRevisionId: row.currentRevisionId } : {}),
    }
  }

  private toRevision(row: typeof contentRevisions.$inferSelect): ContentRevision {
    return {
      id: row.id,
      localizationId: row.localizationId,
      version: row.version,
      status: row.status as ContentRevision['status'],
      document: row.document as Record<string, unknown>,
      ...(row.createdBy ? { createdBy: row.createdBy } : {}),
      createdAt: row.createdAt,
    }
  }
}
