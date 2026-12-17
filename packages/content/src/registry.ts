import { Value } from '@sinclair/typebox/value'

import type { ContentTypeDefinition } from './types.js'

export class ContentTypeRegistry {
  private readonly definitions = new Map<string, ContentTypeDefinition>()

  register(definition: ContentTypeDefinition): this {
    if (this.definitions.has(definition.name)) {
      throw new Error(`Content type already registered: ${definition.name}`)
    }

    const fieldNames = new Set<string>()
    for (const field of definition.fields) {
      if (fieldNames.has(field.name)) {
        throw new Error(`Duplicate field ${field.name} in ${definition.name}`)
      }
      fieldNames.add(field.name)
    }

    this.definitions.set(definition.name, definition)
    return this
  }

  get(name: string): ContentTypeDefinition {
    const definition = this.definitions.get(name)
    if (!definition) throw new Error(`Unknown content type: ${name}`)
    return definition
  }

  has(name: string): boolean {
    return this.definitions.has(name)
  }

  list(): readonly ContentTypeDefinition[] {
    return [...this.definitions.values()]
  }

  validateDocument(type: string, document: Record<string, unknown>): void {
    const definition = this.get(type)

    for (const field of definition.fields) {
      const value = document[field.name]
      if (field.required && (value === undefined || value === null || value === '')) {
        throw new Error(`Missing required field: ${field.name}`)
      }

      if (field.schema && value !== undefined && !Value.Check(field.schema, value)) {
        throw new Error(`Invalid field: ${field.name}`)
      }
    }
  }
}
