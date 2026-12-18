import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ContentNotFoundError, type ContentOperations } from '@nodular/content'

export interface MenuItem {
  readonly pageId: string
  readonly locale: string
  readonly label: string
  readonly children?: readonly MenuItem[]
}

export interface SiteMenu {
  readonly id: string
  readonly name: string
  readonly items: readonly MenuItem[]
}

export interface MenuConfiguration {
  readonly activeMenuId: string | null
  readonly menus: readonly SiteMenu[]
}

export interface MenuSnapshot extends MenuConfiguration {
  readonly version: string
}

export interface NavigationItem {
  readonly label: string
  readonly url: string
  readonly children?: readonly NavigationItem[]
}

export class MenuConflictError extends Error {}

export class MenuWorkspace {
  private readonly path: string
  private saving = false

  constructor(file: URL) {
    this.path = fileURLToPath(file)
  }

  async read(): Promise<MenuSnapshot> {
    let configuration: MenuConfiguration = { activeMenuId: null, menus: [] }
    try {
      configuration = JSON.parse(await readFile(this.path, 'utf8')) as MenuConfiguration
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    return {
      ...configuration,
      version: createHash('sha256').update(JSON.stringify(configuration)).digest('hex'),
    }
  }

  async save(configuration: MenuConfiguration, expectedVersion: string): Promise<MenuSnapshot> {
    if (this.saving) throw new MenuConflictError('Menu modificati da un altro utente')
    this.saving = true
    try {
      const current = await this.read()
      if (current.version !== expectedVersion)
        throw new MenuConflictError('Ricarica i menu prima di salvare')
      const ids = new Set(configuration.menus.map((menu) => menu.id))
      if (
        ids.size !== configuration.menus.length ||
        (configuration.activeMenuId !== null && !ids.has(configuration.activeMenuId))
      ) {
        throw new Error(
          'Il menu attivo deve essere presente e gli identificativi devono essere univoci',
        )
      }
      await mkdir(dirname(this.path), { recursive: true })
      const temporary = `${this.path}.${randomUUID()}.tmp`
      await writeFile(temporary, JSON.stringify(configuration), { flag: 'wx' })
      await rename(temporary, this.path)
      return await this.read()
    } finally {
      this.saving = false
    }
  }

  async navigation(service: ContentOperations, defaultLocale: string) {
    const configuration = await this.read()
    const active = configuration.menus.find((menu) => menu.id === configuration.activeMenuId)
    const items = await this.resolveItems(active?.items ?? [], service, defaultLocale)
    return { name: active?.name ?? '', items }
  }

  private async resolveItems(
    entries: readonly MenuItem[],
    service: ContentOperations,
    defaultLocale: string,
  ): Promise<NavigationItem[]> {
    const items: NavigationItem[] = []
    for (const item of entries) {
      try {
        const page = await service.get(item.pageId, item.locale)
        if (
          page.entry.type !== 'page' ||
          page.localization.locale !== item.locale ||
          page.localization.status !== 'published'
        )
          continue
        const published = await service.getPublic('page', item.locale, page.localization.slug)
        if (published.entry.id !== item.pageId) continue
        const slug = encodeURIComponent(published.localization.slug)
        const children = await this.resolveItems(item.children ?? [], service, defaultLocale)
        items.push({
          label:
            item.label || String(published.revision.document.title ?? published.localization.slug),
          url:
            item.locale === defaultLocale
              ? `/${slug}`
              : `/${encodeURIComponent(item.locale)}/${slug}`,
          ...(children.length ? { children } : {}),
        })
      } catch (error) {
        if (!(error instanceof ContentNotFoundError)) throw error
      }
    }
    return items
  }
}
