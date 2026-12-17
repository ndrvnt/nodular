# ADR-0006: eventi e Transactional Outbox

## Stato

Accepted

## Decisione

Le modifiche editoriali registrano gli eventi nella stessa transazione del database. Un worker li pubblica e attiva job idempotenti tramite BullMQ.

## Conseguenze

Gli eventi non vengono persi dopo il commit e le attività asincrone possono essere ritentate senza duplicare effetti.
