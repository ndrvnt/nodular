# Project brief

## Obiettivo

Realizzare Nodular come CMS single-site, installabile come core Node.js/TypeScript ed estendibile tramite plugin npm e temi. Il sistema deve permettere di:

- definire content type e contenuti strutturati;
- costruire pagine tramite alberi di componenti;
- creare e modificare template Liquid;
- gestire bozze, revisioni, approvazioni, pubblicazioni e localizzazioni;
- generare HTML dinamico, output statico e JSON headless;
- estendere il core tramite contratti versionati, senza modificare gli internals.

## Principi

1. Il core governa sicurezza, workflow e compatibilità.
2. I plugin aggiungono capacità tramite API dichiarate.
3. I template presentano dati preparati; non accedono direttamente al database o a Node.js.
4. Il modello applicativo è indipendente dallo storage.
5. Le modifiche editoriali sono revisionabili, auditabili e reversibili quando possibile.
6. Le operazioni asincrone sono idempotenti e osservabili.
7. Le decisioni importanti sono documentate in ADR.

## Decisioni di base

- TypeScript strict, ESM, Node.js LTS.
- Monorepo pnpm + Turborepo.
- Fastify, PostgreSQL, Drizzle, Redis e BullMQ.
- Liquid per i template; React/Vite per l’admin.
- TipTap per il rich text strutturato.
- TypeBox per schemi e validazione.
- Vitest, Playwright, Pino e OpenTelemetry.
- Docker per sviluppo e distribuzione.
- Licenza Apache-2.0 per i pacchetti ufficiali.

## Non obiettivi dell’MVP

- multi-tenancy;
- collaborazione realtime nell’editor;
- MFA;
- marketplace pubblico dei plugin;
- sandbox completa dei plugin non fidati;
- editor visuale totalmente libero senza schema.
