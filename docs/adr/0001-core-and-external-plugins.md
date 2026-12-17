# ADR-0001: core installabile e plugin esterni

## Stato

Accepted

## Contesto

Il CMS deve essere installabile come prodotto base e personalizzabile senza modificare il core.

## Decisione

Il core sarà distribuito come pacchetto npm. I plugin saranno pacchetti esterni con manifest, lifecycle e API versionata.

## Conseguenze

Il core resta aggiornabile e verificabile. I plugin richiedono compatibilità esplicita, capability e gestione delle migrazioni.
