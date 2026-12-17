import type {
  Autosave,
  ContentEntry,
  ContentRevision,
  LocalizedContent,
  SlugRedirect,
} from './types.js'

export interface ContentStore {
  transaction?<T>(work: (store: ContentStore) => Promise<T>): Promise<T>

  createEntry(entry: ContentEntry): Promise<void>
  getEntry(id: string): Promise<ContentEntry | undefined>
  listEntries(type: string): Promise<readonly ContentEntry[]>
  updateEntry(entry: ContentEntry): Promise<void>

  createLocalization(localization: LocalizedContent): Promise<void>
  getLocalization(entryId: string, locale: string): Promise<LocalizedContent | undefined>
  listLocalizations(entryId: string): Promise<readonly LocalizedContent[]>
  findLocalizationBySlug(
    type: string,
    locale: string,
    slug: string,
  ): Promise<{ entry: ContentEntry; localization: LocalizedContent } | undefined>
  updateLocalization(localization: LocalizedContent): Promise<void>
  setHome(localizationId: string, locale: string): Promise<void>
  findHome(
    type: string,
    locale: string,
  ): Promise<{ entry: ContentEntry; localization: LocalizedContent } | undefined>

  createRevision(revision: ContentRevision): Promise<void>
  getRevision(id: string): Promise<ContentRevision | undefined>
  latestRevision(localizationId: string): Promise<ContentRevision | undefined>
  listRevisions(localizationId: string): Promise<readonly ContentRevision[]>

  saveAutosave(autosave: Autosave): Promise<void>
  addRedirect(redirect: SlugRedirect): Promise<void>
  findRedirect(locale: string, slug: string): Promise<SlugRedirect | undefined>
}
