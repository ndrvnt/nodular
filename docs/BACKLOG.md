# Backlog iniziale

La checklist dettagliata del pannello amministrativo è in [ADMIN-TODO.md](ADMIN-TODO.md).

## P0 — necessario per il primo vertical slice

- [ ] creare una pagina `Page` con titolo e slug;
- [ ] salvarla in PostgreSQL;
- [ ] creare una revisione `draft`;
- [ ] renderizzarla con Liquid;
- [ ] pubblicarla e servirla tramite Fastify;
- [ ] esporre la stessa pagina come JSON;
- [ ] invalidare la cache dopo la pubblicazione;
- [ ] coprire il flusso con un test end-to-end.

## P1 — core editoriale

- [ ] workflow `draft/review/published`;
- [ ] localizzazione `it-IT` e fallback;
- [ ] revisioni e rollback;
- [ ] audit log;
- [ ] media e upload;
- [ ] preview firmata;
- [ ] ruoli e permessi.

## P2 — estensibilità

- [ ] manifest plugin;
- [ ] registry e capability;
- [ ] hook e data provider;
- [ ] plugin content type;
- [ ] plugin admin React;
- [ ] migrazioni plugin;
- [ ] contract test plugin API.

## Definition of Done

Una funzionalità è completata quando:

- ha contratto TypeScript e validazione;
- ha test unitari e, se necessario, integration/e2e;
- registra errori e metriche rilevanti;
- aggiorna documentazione e ADR se cambia un contratto;
- è compatibile con sicurezza, audit e permessi;
- è eseguibile in Docker e nella CI.
