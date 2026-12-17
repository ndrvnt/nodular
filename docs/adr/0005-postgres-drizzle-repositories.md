# ADR-0005: PostgreSQL, Drizzle e repository

## Stato

Accepted

## Decisione

PostgreSQL è lo storage iniziale, Drizzle gestisce query e migrazioni, mentre il dominio usa interfacce repository e unit of work.

## Conseguenze

Il progetto sfrutta transazioni, relazioni e full-text search senza accoppiare il core all’implementazione concreta del database.
