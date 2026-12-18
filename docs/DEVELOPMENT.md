# Guida di sviluppo

## Prerequisiti

- Node.js LTS supportata dal progetto;
- pnpm;
- Docker e Docker Compose;
- accesso a un registry npm per i package pubblicati.

## Comandi previsti

```bash
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm nodular migrate
pnpm nodular doctor
```

## Demo rapida

Per avviare infrastruttura, migrazioni, server, worker e pannello admin:

```bash
./scripts/demo.sh
```

Lo script crea automaticamente un invito amministratore locale e stampa nel
terminale il token monouso da incollare nel pannello. L’email predefinita è
`admin@localhost.test` e può essere cambiata con `DEMO_ADMIN_EMAIL`. Lo script rifiuta
`NODE_ENV=production` perché il token viene volutamente mostrato a video.

Lo script usa automaticamente `docker-compose.host.yml` se l’ambiente Docker non supporta la rete bridge/veth.

## Ambiente locale

Docker Compose avvierà PostgreSQL, Redis e uno storage S3-compatible per lo sviluppo. L’immagine Docker ufficiale `minio/minio` non è più disponibile su Docker Hub; il compose usa quindi un mirror pubblico compatibile. I segreti locali saranno forniti tramite `.env`, mai committati. La configurazione sarà validata all’avvio con TypeBox.

Se Docker non supporta reti bridge/veth, usare il fallback Linux con rete host:

```bash
docker compose -f docker-compose.host.yml up -d
```

In questo caso PostgreSQL, Redis e S3 restano raggiungibili tramite `localhost` sulle porte standard.

Per usare il contenuto persistente PostgreSQL:

```bash
cp .env.example .env
CONTENT_STORAGE=postgres pnpm db:migrate
CONTENT_STORAGE=postgres pnpm --filter @nodular/server dev
```

`SITE_TIMEZONE` definisce il fuso usato dal pannello per inserire e mostrare le
pubblicazioni programmate. Il default è `Europe/Rome`; il database salva sempre
un istante UTC.

Il comando supportato per applicare le migrazioni è `pnpm db:migrate`, che usa il
runner versionato di Nodular in `packages/storage-postgres/src/migrate.ts`.
`drizzle-kit migrate --config drizzle.config.ts` non va usato per applicarle:
Drizzle Kit richiede il proprio `drizzle/meta/_journal.json`, mentre il progetto
mantiene le migrazioni SQL esplicite e il registro `nodular_migrations`.

`pnpm db:generate` resta disponibile per preparare nuove migrazioni Drizzle; dopo
averle revisionate, devono essere compatibili con il runner SQL e committate nella
cartella `packages/storage-postgres/drizzle/`.

Senza `CONTENT_STORAGE=postgres`, il server usa l’implementazione in-memory utile per sviluppo rapido e test end-to-end.

Le route auth iniziali sono:

```text
POST   /api/admin/v1/auth/invites   # bootstrap locale; autenticata in produzione
POST   /api/admin/v1/auth/login     # token invito monouso
GET    /api/admin/v1/auth/session
DELETE /api/admin/v1/auth/session
```

In development il pannello mostra un’azione per generare un invito demo. Il token
restituito viene consumato una sola volta dal login. Le sessioni usano cookie
HTTP-only; l’implementazione Redis è disponibile tramite `@nodular/auth-redis`.
Quando il contenuto usa PostgreSQL, l’identità email della sessione viene risolta
nella tabella `users` e le revisioni salvano sempre il relativo UUID.

Le principali route admin per i contenuti sono:

```text
GET    /api/admin/v1/content/types
GET    /api/admin/v1/content/:type
POST   /api/admin/v1/content/:type
GET    /api/admin/v1/content/:type/:id
PATCH  /api/admin/v1/content/:type/:id
POST   /api/admin/v1/content/:type/:id/autosave
POST   /api/admin/v1/content/:type/:id/transition
POST   /api/admin/v1/content/:type/:id/home
PATCH  /api/admin/v1/content/:type/:id/slug
POST   /api/admin/v1/content/:type/:id/localizations
GET    /api/admin/v1/content/:type/:id/localizations
GET    /api/admin/v1/content/:type/:id/revisions
POST   /api/admin/v1/content/:type/:id/revisions/:revisionId/restore
GET    /api/admin/v1/site/context
```

`content/types` restituisce le definizioni dei content type registrati, senza gli
schemi TypeBox interni. `site/context` restituisce il contratto minimo per
costruire l’editor: locale predefinita, fallback e fuso orario.

L’admin espone `GET /api/admin/v1/templates` e
`PUT /api/admin/v1/templates/:name` per i template pagina del tema starter.
Il salvataggio richiede `expectedVersion`, valida la sintassi Liquid e scrive
gli override in `.nodular/templates/`; il server li ricarica al riavvio.
Nel form delle pagine puoi scegliere tra `page:default`, `page:about` e
`page:contact`. Gli ultimi due sono esempi modificabili dal pannello.
La route `content/:type/:id/home` richiede una localizzazione pubblicata e
mantiene una sola home per lingua. La route pubblica `/` renderizza direttamente
la home della locale predefinita, con fallback configurato, senza modificare l’URL.
Le pagine nella locale predefinita sono raggiungibili come `/:slug`; le altre
usano `/:locale/:slug`. Un URL esplicito come `/it-IT/chi-siamo` viene
canonicalizzato a `/chi-siamo`.

Autosave e transizioni richiedono `expectedVersion`; un conflitto restituisce
`409 VERSION_CONFLICT`. Le revisioni sono snapshot immutabili del documento e
le localizzazioni restano subordinate allo stesso content entry. Una transizione
`scheduled` richiede `scheduledAt` in formato ISO 8601 futuro; il valore viene
persistito in UTC.

Per usare Redis per le sessioni:

```bash
AUTH_STORAGE=redis pnpm --filter @nodular/server dev
```

La configurazione dei plugin può essere cifrata con `PLUGIN_CONFIG_KEY`, una chiave base64url di 32 byte. La chiave non deve essere committata né condivisa tra ambienti.

## Convenzioni

- Conventional Commits;
- Changesets per versionamento e changelog;
- pacchetti ESM;
- nessun `any` implicito;
- ogni contratto pubblico documentato;
- test di integrazione con servizi reali tramite Testcontainers;
- ADR per decisioni architetturali rilevanti.

## Regole per i plugin

Un plugin deve:

1. dichiarare manifest e versioni API;
2. dichiarare capability e permessi;
3. validare la configurazione;
4. fornire test e migrazioni quando necessari;
5. non dipendere dagli internals del core;
6. documentare eventi, route e dati esposti;
7. gestire timeout, retry e idempotenza.

## Anteprima delle bozze

Nell’editor di una pagina in bozza, salvare le modifiche e scegliere “Crea link anteprima”. Il link apre la revisione salvata con il renderer Liquid del sito. L’autosave resta separato dalla revisione visualizzata.

`POST /api/admin/v1/content/page/:id/preview` riceve `{ "locale": "it-IT" }` e restituisce `url` ed `expiresAt`. Il link dura 15 minuti e richiede una sessione dello stesso utente che lo ha generato. La firma vincola pagina e lingua. La risposta HTML usa `no-store`, `noindex, nofollow` e `no-referrer`.

`PREVIEW_SECRET` permette di mantenere la firma tra riavvii e repliche del server. In sua assenza viene generata una chiave casuale a ogni avvio. Il link mostra la revisione salvata corrente della pagina. Le route pubbliche continuano a richiedere la pubblicazione.

## Componenti del tema

I componenti sono registrati in `themes/starter/nodular.theme.json` con `name: "component:<nome>"`, `type: "component"`, `file` Liquid, eventuali `defaultProps` e un eventuale `script` JavaScript. I file sono caricati dal tema all'avvio. Il nome deve usare lettere minuscole, numeri e trattini, iniziando con una lettera.

Nel template Liquid si usa `[[component:counter]]`. Nell'editor del contenuto si sceglie un componente dalla barra degli strumenti: il documento conserva il riferimento, che viene risolto a ogni visualizzazione pubblica o anteprima. Le modifiche al componente si riflettono quindi su tutte le pagine che lo richiamano. Lo script viene servito da `/api/public/v1/components/<nome>.js` e incluso una sola volta nella pagina anche se il componente compare più volte. Gli script dei componenti sono codice trusted del tema.

Il componente `counter` mostra la struttura minima HTML + JavaScript. Un form può usare lo stesso meccanismo per l'interfaccia; l'API o il webhook che riceve i dati deve essere definito separatamente.

Nel pannello admin, la sezione **Componenti** permette di modificare i componenti del tema e di crearne altri con nome, HTML/Liquid e JavaScript opzionale. Le modifiche vengono salvate in `.nodular/components/<nome>.json`, applicate subito al renderer e ricaricate al riavvio del server. I file originali del tema restano la base; per distribuire componenti creati nel pannello occorre includere anche la directory `.nodular/components`. Il salvataggio usa una versione per rilevare modifiche concorrenti.

## Menu di navigazione

La sezione **Menu** permette di creare più menu, ordinare e annidare le voci e scegliere un solo menu attivo per il sito. **Annida** sposta una voce sotto la precedente, **Porta fuori** la inserisce dopo il padre al livello superiore. Su e Giù riordinano le voci nello stesso livello. Ogni spostamento include tutte le sottovoci. La rimozione di un ramo con figli richiede conferma. Il salvataggio applica insieme tutte le modifiche, incluso il menu attivo. Ogni voce fa riferimento a una pagina e alla sua lingua. L’etichetta vuota usa il titolo pubblicato. Le pagine non pubblicate o rimosse e tutti i loro discendenti vengono omessi dal sito. Gli URL vengono risolti al rendering e seguono le modifiche degli slug.

Il tema starter include `component:menu`, modificabile nella sezione Componenti. Il layout lo mostra nell’intestazione attraverso `navigation.main`. Lo stesso componente può essere inserito con `[[component:menu]]` nei template o nel corpo delle pagine. Il contesto Liquid espone `navigation.active.name`, `navigation.active.items` (con `label`, `url` e `children` opzionale per le sottovoci) e `page.url`.

`GET /api/admin/v1/menus` restituisce `version`, `activeMenuId` e `menus`. `PUT /api/admin/v1/menus` salva l’intera configurazione con `expectedVersion`, `activeMenuId` e `menus`. Entrambe le route richiedono una sessione. Ogni menu contiene `id`, `name` e `items`, con `pageId`, `locale`, `label` e `children` opzionale, un array con la stessa struttura. I menu piatti già salvati restano compatibili. Il limite di 100 voci per menu comprende tutti i livelli. Il componente Liquid usa il partial ricorsivo `partial:menu-items` e genera liste HTML annidate visibili anche da tastiera. I conflitti restituiscono `409 VERSION_CONFLICT`.

La configurazione è salvata atomicamente in `.nodular/menus.json`, anche quando i contenuti usano PostgreSQL, seguendo il workspace locale di template e componenti. Questa prima implementazione supporta un solo processo server che scrive nella directory. Conservare `.nodular/` per mantenere menu e personalizzazioni tra avvii e deployment.

Il componente menu include gli stili e lo script `assets/menu.js`. Sopra 48 rem, i sottomenu si aprono al passaggio del mouse o con il pulsante accanto al link. Su mobile, il pulsante Menu apre il pannello hamburger e i pulsanti delle sottovoci espandono i singoli rami. I link dei padri restano navigabili. Tab segue i controlli visibili, Freccia giù sul pulsante porta al primo link del sottomenu, Escape chiude il ramo corrente e riporta il focus al pulsante. Click esterno e cambio di breakpoint chiudono i pannelli. Le istanze multiple hanno identificativi separati. Senza JavaScript tutte le voci rimangono visibili.

## Temi installati e tema attivo

La sezione **Temi** permette di scaricare un tema base in ZIP, caricare più temi e attivarne uno alla volta. Il tema scaricato ha `name: "my-theme"`: usare un identificativo unico con lettere minuscole, numeri e trattini nel file `nodular.theme.json`. Il nome identifica il tema installato. Lo ZIP può contenere i file nella radice o in una singola cartella. Un nome già presente viene rifiutato.

Il tema deve dichiarare `layout:default` e `page:default`. Ogni template dichiara nome, tipo e file Liquid. Il manifest mantiene il formato descritto nell’architettura, con `assets`, `tokens`, `script` dei componenti e relativi `defaultProps`. Le risorse CSS e gli script globali sono inseriti in `content_for_head`, da rendere nel layout con `{{ content_for_head | raw }}`. Le risorse pubbliche dichiarate nel manifest sono disponibili sotto `/api/public/v1/themes/:id/assets/<percorso-nel-tema>`. Gli script dei componenti vengono inclusi solo quando servono, con URL che identificano il tema (`/api/public/v1/themes/:id/components/:name.js`). In questo modo una pagina già caricata continua a usare lo script del proprio tema anche se cambia il tema attivo. Le route precedenti dei componenti restano disponibili per compatibilità.

Il caricamento accetta ZIP fino a 10 MB, con massimo 1000 file e 30 MB dopo la decompressione. Prima dell’installazione vengono controllati manifest, percorsi, file dichiarati e sintassi Liquid. L’installazione aggiunge il tema all’elenco. Per attivarlo occorre usare **Attiva tema**. Prima del cambio vengono renderizzate le pagine pubblicate: un tema con componenti mancanti o altri errori viene rifiutato mantenendo il tema corrente. I temi contengono codice browser trusted e devono provenire da una fonte controllata.

I temi caricati vengono conservati in `.nodular/themes/<nome>/`. La selezione attiva è persistita in `.nodular/theme.json`. Le modifiche agli editor di template e componenti sono isolate per tema in `.nodular/theme-overrides/<nome>/`. Lo starter mantiene i percorsi precedenti `.nodular/templates/` e `.nodular/components/`, preservando le personalizzazioni esistenti. Conservare l’intera directory `.nodular/` per il backup e il deployment. Questa implementazione prevede un solo processo server che gestisce le modifiche locali.

Le route admin richiedono una sessione:

- `GET /api/admin/v1/themes` restituisce temi, tema attivo e versione della selezione;
- `POST /api/admin/v1/themes` riceve lo ZIP binario con `Content-Type: application/zip`;
- `POST /api/admin/v1/themes/:id/activate` riceve `expectedVersion` e applica il cambio dopo la validazione;
- `GET /api/admin/v1/themes/base.zip` scarica il pacchetto base con istruzioni.

### Editor CSS e JavaScript

Nella sezione **Temi**, il pannello **CSS e JavaScript del tema attivo** elenca i file CSS e JavaScript dichiarati nel manifest e gli script dei componenti. L’editor Monaco usa il linguaggio del file selezionato. Il cambio di file chiede conferma quando ci sono modifiche non salvate. **Salva file** applica il codice al sito, mentre **Ricarica file** permette di recuperare la versione corrente dopo un conflitto. Ricaricare la pagina pubblica per caricare le modifiche salvate.

Gli asset globali vengono salvati atomicamente in `.nodular/theme-overrides/<tema>/files/<percorso-nel-tema>`. Gli script dei componenti usano lo stesso archivio dell’editor Componenti e ne preservano l’HTML/Liquid. Entrambi gli editor controllano le versioni per evitare sovrascritture concorrenti. Il file originale del tema resta la base. Gli override sono ricaricati dopo il riavvio e restano separati quando cambia il tema attivo.

Le route richiedono una sessione e operano solo sui file dichiarati dal tema attivo:

- `GET /api/admin/v1/themes/active/files` restituisce `themeId` e i descrittori dei file;
- `GET /api/admin/v1/themes/active/file?themeId=...&fileId=...` restituisce sorgente e versione;
- `PUT /api/admin/v1/themes/active/file` riceve `themeId`, `fileId`, `source` ed `expectedVersion` e restituisce il file aggiornato.

Gli identificativi sono `asset:<percorso>` per gli asset globali e `component:<nome>` per gli script dei componenti. Un cambio di tema o un conflitto di versione restituisce `409 VERSION_CONFLICT`. Il sorgente può essere vuoto e ha un limite di 1.048.576 caratteri. Gli asset pubblici usano `Cache-Control: no-cache`.
