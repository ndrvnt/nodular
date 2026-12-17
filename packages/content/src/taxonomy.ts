import { createEntityId } from '@nodular/core'

import type { TaxonomyDefinition, TaxonomyTerm } from './types.js'

export class TaxonomyRegistry {
  private readonly definitions = new Map<string, TaxonomyDefinition>()
  private readonly terms = new Map<string, TaxonomyTerm>()

  register(definition: TaxonomyDefinition): this {
    if (this.definitions.has(definition.name)) {
      throw new Error(`Taxonomy already registered: ${definition.name}`)
    }
    this.definitions.set(definition.name, definition)
    return this
  }

  addTerm(input: Omit<TaxonomyTerm, 'id'>): TaxonomyTerm {
    if (!this.definitions.has(input.taxonomy)) {
      throw new Error(`Unknown taxonomy: ${input.taxonomy}`)
    }

    const duplicate = [...this.terms.values()].some(
      (term) => term.taxonomy === input.taxonomy && term.slug === input.slug,
    )
    if (duplicate) throw new Error(`Taxonomy term already exists: ${input.taxonomy}/${input.slug}`)

    const term = { ...input, id: createEntityId() }
    this.terms.set(term.id, term)
    return term
  }

  listTerms(taxonomy: string): readonly TaxonomyTerm[] {
    if (!this.definitions.has(taxonomy)) throw new Error(`Unknown taxonomy: ${taxonomy}`)
    return [...this.terms.values()].filter((term) => term.taxonomy === taxonomy)
  }
}
