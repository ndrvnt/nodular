# Architettura

## Struttura del monorepo

```text
apps/
  server/                 # HTTP, rendering dinamico, API
  admin/                  # React + Vite

packages/
  core/                   # dominio, workflow, sicurezza, registry
  plugin-api/             # contratti pubblici per i plugin
  renderer/               # Liquid, layout, componenti, output
  content/                # content type, revisioni, localizzazioni
  storage/                # interfacce repository e provider
  storage-postgres/       # adapter PostgreSQL/Drizzle
  storage-local/          # storage locale per sviluppo
  storage-s3/             # storage S3-compatible
  cache/                  # interfaccia cache
  cache-memory/
  cache-redis/
  queue/                  # contratti BullMQ e job
  cli/                    # comando nodular

plugins/
  seo/
  search/
  webhooks/
  image-processing/

themes/
  default/
  starter/

docs/
  adr/
```

## Flusso di una richiesta

```text
request
  → route core/plugin
  → locale e pagina
  → contenuto pubblicato o preview autorizzata
  → data provider
  → hook controllati
  → component tree
  → renderer Liquid
  → sanitizzazione e metadata
  → cache
  → HTML o JSON
```

## Flusso editoriale

```text
draft → review → scheduled → published → archived
```

Le transizioni sono autorizzate da ruolo, content type, lingua e permessi. Salvataggio, revisione, audit e stato vengono aggiornati nella stessa transazione; gli effetti esterni passano dalla Transactional Outbox.

## Pacchetti e dipendenze

I plugin dipendono solo da `@nodular/plugin-api`. Il renderer dipende da contratti di contenuto e template, non da Fastify. Gli adapter infrastrutturali implementano interfacce del core senza trascinare il database nel dominio.

## Runtime

```text
web       → HTTP, API, preview e rendering dinamico
worker    → BullMQ, media, webhook e build statiche
scheduler → attività pianificate, con leader election Redis
admin     → asset React statici
```

Ogni processo ha scope, pool di connessioni, limiti di risorse e shutdown graduale propri.

## Sicurezza

- plugin trusted nel primo MVP, ma con capability dichiarate;
- plugin e temi verificati per versione, integrità e compatibilità;
- sessioni Redis, cookie HTTP-only/Secure/SameSite e CSRF;
- Argon2id, inviti amministrativi e verifica email;
- rate limiting, body limits e security headers;
- media privati con URL firmati;
- template senza accesso diretto a Node.js o al filesystem;
- audit log e tracing per le operazioni sensibili.
