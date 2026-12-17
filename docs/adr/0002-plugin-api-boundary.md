# ADR-0002: contratto plugin separato dal core

## Stato

Accepted

## Decisione

I plugin dipenderanno da `@nodular/plugin-api` e non dagli internals di `@nodular/core`. Il core controlla registry, lifecycle, permessi, timeout ed errori.

## Conseguenze

È possibile evolvere l’implementazione del core mantenendo stabile il contratto pubblico. I plugin non possono sostituire arbitrariamente workflow, router o sicurezza.
