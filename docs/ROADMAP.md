# Roadmap

## Milestone 0 — Fondazioni

- [x] inizializzare pnpm, Turborepo e TypeScript strict;
- [x] configurare ESM, tsup, tsx, ESLint e Prettier;
- [x] configurare Vitest, Playwright e Testcontainers;
- [x] creare Docker Compose con PostgreSQL, Redis e MinIO;
- [x] impostare CI GitHub Actions e Changesets;
- [x] scrivere gli ADR iniziali;
- [ ] generare e committare `pnpm-lock.yaml`;
- [ ] eseguire lint, typecheck, test e build in un ambiente con accesso al registry npm;
- [ ] eseguire il test end-to-end con il server Nodular.

## Milestone 1 — Core e persistenza

- [x] container interno con lifecycle singleton/scoped/transient;
- [x] configurazione TypeBox e validazione all’avvio;
- [x] UUIDv7 e timestamp UTC;
- [x] contratti repository e unit of work;
- [x] schema iniziale PostgreSQL/Drizzle;
- [x] adapter PostgreSQL/Drizzle operativo;
- [x] migrazione iniziale e repository outbox;
- [x] Transactional Outbox dispatcher e Unit of Work transazionale;
- [x] Event Bus tipizzato;
- [x] repository audit log;

## Milestone 2 — Contenuti

- [x] content type e registry;
- [x] campi base e validazione;
- [x] revisioni, autosave e optimistic locking;
- [x] workflow editoriale;
- [x] localizzazioni e fallback;
- [x] slug, redirect persistenti e API CRUD admin/public versionate;
- [ ] relazioni persistenti;
- [ ] storico redirect e tassonomie persistenti.

## Milestone 3 — Rendering e temi

- [x] renderer Liquid sicuro;
- [x] layout, template, partial e component registry;
- [x] manifest dei template;
- [x] temi e design token;
- [x] Monaco Editor;
- [x] preview firmate;
- [x] output statico locale con release atomiche;
- [x] collegamento del renderer alle route pubbliche;
- [ ] adapter static output S3/CDN.

## Milestone 4 — Admin e plugin

- [x] autenticazione, sessioni Redis e inviti;
- [x] RBAC, gruppi, ownership e permessi per lingua/campo;
- [x] admin React/Vite;
- [x] editor a blocchi e TipTap;
- [x] plugin API e SDK admin;
- [x] plugin SEO, search, webhooks e immagini;
- [x] configurazione plugin e migrazioni;
- [x] collegamento dell’autenticazione alle route Fastify;
- [x] persistenza di ruoli, gruppi e assegnazioni utenti;
- [x] persistenza cifrata della configurazione plugin;
- [x] persistenza dell’installazione e dello stato dei plugin.

## Milestone 5 — Operazioni

- [x] BullMQ, scheduler e leader election;
- [x] cache memory/Redis;
- [x] media local/S3 e Sharp;
- [x] backup cifrati e restore;
- [x] import/export e pacchetti deploy;
- [x] health check, metriche e tracing;
- [x] worker e immagini Docker non-root;
- [ ] alert e rolling deploy in ambiente reale.
