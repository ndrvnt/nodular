import { describe, expect, it } from 'vitest'

import { ContentTypeRegistry } from './registry.js'
import { InMemoryContentService, VersionConflictError } from './service.js'
import { TaxonomyRegistry } from './taxonomy.js'

function createService() {
  const registry = new ContentTypeRegistry().register({
    name: 'page',
    version: 1,
    localized: true,
    public: true,
    fields: [{ name: 'title', type: 'text', required: true }],
  })

  return new InMemoryContentService(registry, {
    defaultLocale: 'it-IT',
    fallbackLocales: ['en-US'],
  })
}

describe('content service', () => {
  it('crea revisioni e protegge gli aggiornamenti concorrenti', () => {
    const service = createService()
    const created = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'chi-siamo',
      document: { title: 'Chi siamo' },
    })

    expect(created.localization.version).toBe(1)
    const updated = service.updateDraft({
      id: created.entry.id,
      locale: 'it-IT',
      document: { title: 'Chi siamo davvero' },
      expectedVersion: 1,
    })

    expect(updated.localization.version).toBe(2)
    expect(() =>
      service.updateDraft({
        id: created.entry.id,
        locale: 'it-IT',
        document: { title: 'Conflitto' },
        expectedVersion: 1,
      }),
    ).toThrow(VersionConflictError)
  })

  it('pubblica e risolve il fallback locale', () => {
    const service = createService()
    const created = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'home',
      document: { title: 'Home' },
    })
    service.transition(created.entry.id, 'it-IT', 'review', 1)
    service.transition(created.entry.id, 'it-IT', 'published', 1)

    const result = service.getPublic('page', 'en-US', 'home')
    expect(result.resolvedLocale).toBe('it-IT')
    expect(result.usedFallback).toBe(true)
  })

  it('imposta una sola home pubblicata per lingua', () => {
    const service = createService()
    const first = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'prima-home',
      document: { title: 'Prima home' },
    })
    service.transition(first.entry.id, 'it-IT', 'review', 1)
    service.transition(first.entry.id, 'it-IT', 'published', 1)

    const second = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'seconda-home',
      document: { title: 'Seconda home' },
    })
    service.transition(second.entry.id, 'it-IT', 'review', 1)
    service.transition(second.entry.id, 'it-IT', 'published', 1)

    expect(() => service.setHome(first.entry.id, 'it-IT')).not.toThrow()
    expect(service.getHome('page', 'it-IT')?.entry.id).toBe(first.entry.id)

    service.setHome(second.entry.id, 'it-IT')
    expect(service.getHome('page', 'it-IT')?.entry.id).toBe(second.entry.id)
    expect(service.get(first.entry.id, 'it-IT').localization.isHome).toBe(false)
  })

  it('mantiene redirect quando cambia lo slug', () => {
    const service = createService()
    const created = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'vecchio-slug',
      document: { title: 'Pagina' },
    })

    service.updateSlug(created.entry.id, 'it-IT', 'nuovo-slug', 1)
    expect(service.resolveRedirect('it-IT', 'vecchio-slug')?.to).toBe('nuovo-slug')
  })

  it('programma i contenuti e ripristina una revisione come nuova bozza', () => {
    const service = createService()
    const created = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'programma',
      document: { title: 'Titolo iniziale' },
    })
    const updated = service.updateDraft({
      id: created.entry.id,
      locale: 'it-IT',
      document: { title: 'Titolo aggiornato' },
      expectedVersion: 1,
    })
    const scheduleAt = new Date(Date.now() + 60_000)

    service.transition(created.entry.id, 'it-IT', 'review', updated.localization.version)
    const scheduled = service.transition(
      created.entry.id,
      'it-IT',
      'scheduled',
      updated.localization.version,
      scheduleAt,
    )

    expect(scheduled.localization.scheduledAt?.getTime()).toBe(scheduleAt.getTime())
    const restored = service.restoreRevision({
      id: created.entry.id,
      locale: 'it-IT',
      revisionId: created.revision.id,
      expectedVersion: updated.localization.version,
    })
    expect(restored.localization.status).toBe('draft')
    expect(restored.localization.version).toBe(3)
    expect(restored.revision.document.title).toBe('Titolo iniziale')
    expect(restored.localization.scheduledAt).toBeUndefined()
  })

  it('registra tassonomie e termini', () => {
    const taxonomies = new TaxonomyRegistry().register({
      name: 'category',
      label: 'Categoria',
      localized: true,
    })
    const term = taxonomies.addTerm({ taxonomy: 'category', slug: 'news', label: 'News' })

    expect(taxonomies.listTerms('category')).toEqual([term])
  })
})
