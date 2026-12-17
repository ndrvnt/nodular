# ADR-0007: container e configurazione del core

## Stato

Accepted

## Decisione

Nodular usa un container interno minimale, senza decoratori, con lifecycle `singleton`, `scoped` e `transient`. La configurazione viene validata all’avvio con TypeBox.

## Conseguenze

I servizi sono registrati esplicitamente e possono essere sostituiti nei test o dagli adapter dell’installazione. Una configurazione invalida impedisce l’avvio invece di produrre errori più avanti nel runtime.
