import { readFile } from 'node:fs/promises'
import { readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import postgres, { type Sql } from 'postgres'

const packageDirectory = dirname(fileURLToPath(import.meta.url))
const migrationsDirectory = join(packageDirectory, '../drizzle')

async function ensureMigrationsTable(client: Sql): Promise<void> {
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS nodular_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
}

export async function migrateDatabase(
  client: Sql,
  directory = migrationsDirectory,
): Promise<readonly string[]> {
  await ensureMigrationsTable(client)
  const applied: string[] = []
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort()

  for (const file of files) {
    const [existing] = await client<{ id: string }[]>`
      SELECT id FROM nodular_migrations WHERE id = ${file}
    `

    if (existing) continue

    const migration = await readFile(join(directory, file), 'utf8')
    const statements = migration
      .split(/;\s*(?:\n|$)/)
      .map((statement) => statement.trim())
      .filter(Boolean)

    await client.begin(async (transaction) => {
      for (const statement of statements) {
        await transaction.unsafe(statement)
      }

      await transaction`
        INSERT INTO nodular_migrations (id) VALUES (${file})
      `
    })

    applied.push(file)
  }

  return applied
}

async function run(): Promise<void> {
  const client = postgres(
    process.env.DATABASE_URL ?? 'postgres://nodular:nodular@localhost:5432/nodular',
  )

  try {
    for (const migration of await migrateDatabase(client)) {
      console.log(`Applied migration ${migration}`)
    }
  } finally {
    await client.end()
  }
}

const entrypoint = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : undefined

if (entrypoint === import.meta.url) {
  await run()
}
