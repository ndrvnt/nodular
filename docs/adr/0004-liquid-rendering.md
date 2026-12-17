# ADR-0004: rendering Liquid controllato

## Stato

Accepted

## Decisione

I template usano Liquid. Ricevono solo un context preparato e data provider dichiarati; non possono accedere direttamente a Node.js, database o filesystem.

## Conseguenze

Il rendering è più prevedibile e sicuro. Le capacità dinamiche devono essere esposte tramite funzioni, componenti o provider registrati.
