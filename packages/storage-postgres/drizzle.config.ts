import { defineConfig } from 'drizzle-kit'

// Questo file configura la generazione delle migrazioni. L'applicazione delle
// migrazioni avviene tramite src/migrate.ts, richiamato da `pnpm db:migrate`.
export default defineConfig({
  schema: './src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://nodular:nodular@localhost:5432/nodular',
  },
})
