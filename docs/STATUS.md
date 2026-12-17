# Stato del progetto

## Milestone corrente

Milestone 4 — Admin e plugin, con il primo incremento P0 del pannello in lavorazione.

## Completato

- monorepo pnpm/Turborepo;
- TypeScript strict ed ESM;
- configurazione tsup, tsx, ESLint, Prettier e Vitest;
- configurazione Playwright e Testcontainers;
- Docker Compose con PostgreSQL, Redis e MinIO;
- workflow CI e release con GitHub Actions;
- Changesets;
- ADR iniziali;
- pacchetti iniziali `@nodular/plugin-api`, `@nodular/core`, `@nodular/renderer` e `@nodular/storage`;
- server Fastify minimale con health check;
- admin React/Vite minimale.

## Milestone 1 completato finora

- container interno con lifecycle singleton/scoped/transient;
- configurazione TypeBox e validazione all’avvio;
- generazione di UUIDv7;
- Event Bus tipizzato;
- contratti repository, Unit of Work, audit e outbox;
- primo schema Drizzle PostgreSQL;
- package `@nodular/storage-postgres`.
- connessione PostgreSQL e repository outbox/audit;
- runner della migrazione iniziale SQL.
- dispatcher Transactional Outbox;
- Unit of Work PostgreSQL basata sulle transazioni Drizzle;
- test d’integrazione PostgreSQL predisposto con Testcontainers.

## Milestone 2 completato finora

- registry dei content type;
- validazione dei campi obbligatori e degli schema TypeBox;
- revisioni e autosave;
- optimistic locking;
- workflow editoriale;
- localizzazione e fallback;
- slug e vincoli di unicità;
- API admin/public versionate;
- test end-to-end del flusso editoriale predisposto.
- `ContentStore` astratto e `PersistentContentService`;
- `PostgresContentStore` con revisioni, autosave, slug e redirect;
- server configurabile con `CONTENT_STORAGE=postgres`.

## Milestone 3 completato finora

- registry dei template e manifest dei temi;
- renderer Liquid con accesso a template registrati;
- composizione layout, pagine e componenti;
- preview token firmati e temporanei;
- output statico locale con release atomiche;
- tema starter Nodular;
- componente Monaco per la modifica dei template;
- route HTML pubblica con caricamento del tema starter.

## Milestone 4 completato finora

- `@nodular/auth` con sessioni, inviti e token monouso;
- adapter `@nodular/auth-redis`;
- `@nodular/access` con RBAC, gruppi, lingue e content type;
- `@nodular/admin-sdk` per API ed estensioni admin;
- plugin registry del core;
- plugin ufficiali SEO, search, webhooks e image-processing;
- editor TipTap a blocchi e Monaco per i template;
- schema PostgreSQL per utenti, inviti, ruoli, permessi e gruppi.
- route Fastify per inviti e sessioni cookie;
- login admin tramite token invito monouso, session guard sulle API content e logout;
- shell React admin con session restore, login e proxy Vite verso il server;
- routing client-side per dashboard, pagine e template;
- sidebar responsive e titoli di sezione;
- elenco pagine con stati vuoto, caricamento ed errore;
- creazione e modifica di pagine con titolo, slug, locale, documento TipTap e salvataggio bozza;
- controllo optimistic locking con `expectedVersion` e gestione dei conflitti;
- autosave con debounce lato admin e indicatore di stato;
- route per workflow, localizzazioni e cronologia revisioni;
- transizioni editoriali e creazione di localizzazioni dall’editor;
- elenco admin con ricerca, filtri, ordinamento e paginazione lato interfaccia;
- gestione timeout sessione, redirect al login e `ErrorBoundary` dell’admin;
- programmazione editoriale con `scheduledAt` ISO futuro, persistenza PostgreSQL e UTC;
- contesto sito admin autenticato con locale predefinita, fallback e `SITE_TIMEZONE`;
- editor guidato dai `ContentTypeDefinition` con campi base e JSON strutturato;
- confronto JSON tra revisioni e ripristino come nuova bozza;
- selezione persistente della home per lingua dalla lista pagine e redirect della route `/`;
- editor Monaco dei template pagina con salvataggio persistente e due esempi About/Contatti;
- repository PostgreSQL per ruoli, gruppi e assegnazioni utenti;
- configurazione plugin cifrata;
- stato di installazione plugin persistente.

## Milestone 5 completato finora

- `@nodular/cache` con adapter in-memory;
- `@nodular/cache-redis`;
- `@nodular/queue` con BullMQ e leader election Redis;
- `@nodular/media` e `@nodular/media-s3`;
- processamento immagini con Sharp;
- backup cifrati locali;
- planner dry-run per pacchetti di deploy;
- metriche, logging Pino e tracing OpenTelemetry;
- worker BullMQ;
- Dockerfile runtime non-root.
- script `scripts/demo.sh` per avvio completo della demo.

## Verifica ambiente

Le verifiche mirate del primo incremento P0 sono passate:

- `@nodular/admin` typecheck, test router e build Vite;
- `@nodular/admin-sdk` build;
- test API del server per autenticazione e protezione content.

Restano due limitazioni locali: il typecheck monorepo avviato tramite Turbo eredita un pnpm 12 mentre il progetto pinna pnpm 9.15.9, e il runtime dell’agente non può aprire porte Docker/socket di rete. Sono limitazioni dell’ambiente, non errori del codice verificato.

## Prossimo passo

Proseguire il P0 con anteprima autenticata, dashboard editoriale e applicazione dei permessi all’interfaccia.

In un ambiente con accesso al registry:

```bash
pnpm install
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```
