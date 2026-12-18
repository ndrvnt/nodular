import { Type } from '@sinclair/typebox'
import type { FastifyInstance } from 'fastify'

import type { AuthService } from '@nodular/auth'
import type { ContentTypeRegistry, FieldDefinition } from '@nodular/content'

import { requireSession } from './auth.js'

const fieldType = Type.Union([
  Type.Literal('text'),
  Type.Literal('richText'),
  Type.Literal('number'),
  Type.Literal('boolean'),
  Type.Literal('date'),
  Type.Literal('datetime'),
  Type.Literal('select'),
  Type.Literal('multiSelect'),
  Type.Literal('media'),
  Type.Literal('relation'),
  Type.Literal('repeater'),
  Type.Literal('component'),
])

const relation = Type.Object({
  targetType: Type.String({ minLength: 1 }),
  cardinality: Type.Union([Type.Literal('one'), Type.Literal('many')]),
  required: Type.Optional(Type.Boolean()),
  onMissing: Type.Union([
    Type.Literal('required'),
    Type.Literal('optional'),
    Type.Literal('fallback'),
  ]),
})

const field = Type.Object({
  name: Type.String({ minLength: 1 }),
  type: fieldType,
  required: Type.Optional(Type.Boolean()),
  localized: Type.Optional(Type.Boolean()),
  options: Type.Optional(Type.Array(Type.String())),
  relation: Type.Optional(relation),
})

const contentType = Type.Object({
  name: Type.String({ minLength: 1 }),
  version: Type.Integer({ minimum: 1 }),
  localized: Type.Boolean(),
  public: Type.Boolean(),
  fields: Type.Array(field),
})

const contentTypesResponse = Type.Array(contentType)

type FieldResponse = {
  name: string
  type: FieldDefinition['type']
  required?: boolean
  localized?: boolean
  options?: readonly string[]
  relation?: FieldDefinition['relation']
}

function schemaOptions(fieldDefinition: FieldDefinition): readonly string[] | undefined {
  if (!fieldDefinition.schema || typeof fieldDefinition.schema !== 'object') return undefined

  const schema = fieldDefinition.schema as {
    enum?: unknown
    anyOf?: unknown
    const?: unknown
  }
  if (
    Array.isArray(schema.enum) &&
    schema.enum.every((value): value is string => typeof value === 'string')
  ) {
    return schema.enum
  }

  if (!Array.isArray(schema.anyOf)) return undefined
  const values = schema.anyOf.map((item) => {
    if (!item || typeof item !== 'object') return undefined
    const literal = (item as { const?: unknown }).const
    return typeof literal === 'string' ? literal : undefined
  })
  return values.every((value): value is string => typeof value === 'string') ? values : undefined
}

function serializeField(fieldDefinition: FieldDefinition): FieldResponse {
  const options = fieldDefinition.options ?? schemaOptions(fieldDefinition)
  return {
    name: fieldDefinition.name,
    type: fieldDefinition.type,
    ...(fieldDefinition.required !== undefined ? { required: fieldDefinition.required } : {}),
    ...(fieldDefinition.localized !== undefined ? { localized: fieldDefinition.localized } : {}),
    ...(options ? { options } : {}),
    ...(fieldDefinition.relation ? { relation: fieldDefinition.relation } : {}),
  }
}

export function registerContentTypeRoutes(
  app: FastifyInstance,
  registry: ContentTypeRegistry,
  auth: AuthService,
  pageTemplates?: () => readonly string[],
): void {
  app.get(
    '/api/admin/v1/content/types',
    {
      preHandler: requireSession(auth),
      schema: { response: { 200: contentTypesResponse } },
    },
    async () =>
      registry.list().map((definition) => ({
        name: definition.name,
        version: definition.version,
        localized: definition.localized,
        public: definition.public,
        fields: definition.fields.map((field) =>
          serializeField(
            definition.name === 'page' && field.name === 'template' && pageTemplates
              ? { ...field, options: pageTemplates() }
              : field,
          ),
        ),
      })),
  )
}
