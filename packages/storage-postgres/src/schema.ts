import {
  boolean,
  index,
  integer,
  jsonb,
  primaryKey,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

export const contentEntries = pgTable(
  'content_entries',
  {
    id: uuid('id').primaryKey(),
    type: varchar('type', { length: 128 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('content_entries_type_idx').on(table.type)],
)

export const contentLocalizations = pgTable(
  'content_localizations',
  {
    id: uuid('id').primaryKey(),
    contentId: uuid('content_id')
      .notNull()
      .references(() => contentEntries.id),
    locale: varchar('locale', { length: 16 }).notNull(),
    slug: varchar('slug', { length: 512 }).notNull(),
    status: varchar('status', { length: 32 }).notNull(),
    version: integer('version').notNull().default(1),
    currentRevisionId: uuid('current_revision_id'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    isHome: boolean('is_home').notNull().default(false),
  },
  (table) => [
    index('content_localizations_content_idx').on(table.contentId),
    index('content_localizations_locale_slug_idx').on(table.locale, table.slug),
    uniqueIndex('content_localizations_locale_slug_unique').on(table.locale, table.slug),
    uniqueIndex('content_localizations_content_locale_unique').on(table.contentId, table.locale),
  ],
)

export const contentRevisions = pgTable(
  'content_revisions',
  {
    id: uuid('id').primaryKey(),
    localizationId: uuid('localization_id')
      .notNull()
      .references(() => contentLocalizations.id),
    version: integer('version').notNull(),
    status: varchar('status', { length: 32 }).notNull(),
    document: jsonb('document').notNull(),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('content_revisions_localization_idx').on(table.localizationId)],
)

export const contentAutosaves = pgTable('content_autosaves', {
  localizationId: uuid('localization_id')
    .primaryKey()
    .references(() => contentLocalizations.id),
  baseVersion: integer('base_version').notNull(),
  document: jsonb('document').notNull(),
  updatedBy: uuid('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
})

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').primaryKey(),
    type: varchar('type', { length: 255 }).notNull(),
    aggregateId: uuid('aggregate_id').notNull(),
    payload: jsonb('payload').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (table) => [index('outbox_events_unpublished_idx').on(table.publishedAt, table.occurredAt)],
)

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey(),
    actorId: uuid('actor_id'),
    action: varchar('action', { length: 128 }).notNull(),
    resourceType: varchar('resource_type', { length: 128 }).notNull(),
    resourceId: uuid('resource_id').notNull(),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('audit_logs_resource_idx').on(table.resourceType, table.resourceId)],
)

export const slugRedirects = pgTable(
  'slug_redirects',
  {
    id: uuid('id').primaryKey(),
    locale: varchar('locale', { length: 16 }).notNull(),
    fromSlug: varchar('from_slug', { length: 512 }).notNull(),
    toSlug: varchar('to_slug', { length: 512 }).notNull(),
    statusCode: integer('status_code').notNull().default(301),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex('slug_redirects_locale_from_unique').on(table.locale, table.fromSlug)],
)

export const taxonomies = pgTable('taxonomies', {
  id: uuid('id').primaryKey(),
  name: varchar('name', { length: 128 }).notNull().unique(),
  label: varchar('label', { length: 255 }).notNull(),
  localized: boolean('localized').notNull().default(true),
})

export const taxonomyTerms = pgTable(
  'taxonomy_terms',
  {
    id: uuid('id').primaryKey(),
    taxonomyId: uuid('taxonomy_id')
      .notNull()
      .references(() => taxonomies.id),
    slug: varchar('slug', { length: 255 }).notNull(),
    label: varchar('label', { length: 255 }).notNull(),
    parentId: uuid('parent_id'),
  },
  (table) => [uniqueIndex('taxonomy_terms_taxonomy_slug_unique').on(table.taxonomyId, table.slug)],
)

export const contentTaxonomyTerms = pgTable(
  'content_taxonomy_terms',
  {
    contentId: uuid('content_id')
      .notNull()
      .references(() => contentEntries.id),
    termId: uuid('term_id')
      .notNull()
      .references(() => taxonomyTerms.id),
  },
  (table) => [primaryKey({ columns: [table.contentId, table.termId] })],
)

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: varchar('email', { length: 320 }).notNull().unique(),
  status: varchar('status', { length: 32 }).notNull().default('invited'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
})

export const invites = pgTable('invites', {
  id: uuid('id').primaryKey(),
  email: varchar('email', { length: 320 }).notNull(),
  tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
})

export const roles = pgTable('roles', {
  id: uuid('id').primaryKey(),
  name: varchar('name', { length: 128 }).notNull().unique(),
})

export const permissions = pgTable('permissions', {
  id: uuid('id').primaryKey(),
  name: varchar('name', { length: 128 }).notNull().unique(),
})

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })],
)

export const groups = pgTable('groups', {
  id: uuid('id').primaryKey(),
  name: varchar('name', { length: 128 }).notNull().unique(),
})

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleId] })],
)

export const userGroups = pgTable(
  'user_groups',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
  },
  (table) => [primaryKey({ columns: [table.userId, table.groupId] })],
)

export const pluginConfigs = pgTable('plugin_configs', {
  pluginName: varchar('plugin_name', { length: 255 }).primaryKey(),
  encryptedPayload: text('encrypted_payload').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
})

export const pluginInstallations = pgTable('plugin_installations', {
  name: varchar('name', { length: 255 }).primaryKey(),
  version: varchar('version', { length: 64 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('installed'),
  integrity: varchar('integrity', { length: 255 }),
  installedAt: timestamp('installed_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
})
