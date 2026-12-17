# TODO pannello admin

Checklist operativa delle funzioni da implementare nel pannello React/Vite di Nodular.
Le voci già presenti nel codice sono marcate `[x]`; le altre restano attività aperte.

## Stato attuale

- [x] shell React/Vite dell’admin;
- [x] login tramite token invito monouso;
- [x] sessione con cookie HTTP-only e ripristino automatico;
- [x] logout;
- [x] proxy Vite verso il server Fastify;
- [x] protezione delle API content admin con session guard;
- [x] editor TipTap e Monaco presenti come componenti base;
- [x] collegamento dell’elenco e dell’editor pagina alle API persistenti;
- [ ] ruoli e permessi applicati realmente all’interfaccia e alle API.

## P0 — base utilizzabile

### Autenticazione e sessione

- [x] mostrare errori di sessione scaduta e riportare automaticamente al login;
- [x] aggiungere stato di caricamento globale e `ErrorBoundary`;
- [x] mostrare scadenza della sessione e gestire il timeout lato client;
- [ ] completare il bootstrap degli inviti in produzione tramite CLI o comando amministrativo;
- [ ] aggiungere rate limit e audit sugli endpoint auth;
- [ ] aggiungere test browser del login, logout e accesso negato.

### Shell e navigazione

- [x] introdurre routing client-side per dashboard, contenuti e template;
- [ ] creare sidebar con sezioni filtrate dai permessi dell’utente;
- [x] aggiungere navigazione persistente e titolo della sezione corrente;
- [ ] aggiungere notifiche toast per successo, errore e conflitti di versione;
- [x] aggiungere layout responsive per tablet e mobile;
- [ ] verificare navigazione da tastiera, focus e contrasto WCAG.

### Dashboard

- [ ] mostrare riepilogo bozze, revisioni in attesa, pubblicazioni programmate e ultimi eventi;
- [ ] mostrare attività recenti dell’utente;
- [ ] mostrare stato di PostgreSQL, Redis, worker e storage media agli utenti autorizzati;
- [ ] aggiungere azioni rapide: nuova pagina, invito utente, upload media.

## P0 — gestione contenuti

### Elenco contenuti

- [x] visualizzare elenco per content type;
- [x] filtrare per stato e locale;
- [x] cercare per titolo, slug e identificativo;
- [x] ordinare per aggiornamento e titolo;
- [x] paginare lato admin e scegliere la dimensione della pagina;
- [ ] salvare viste e filtri personali;
- [x] gestire stati vuoto, caricamento ed errore;
- [x] indicare dalla lista la localizzazione pubblicata usata come home del sito;
- [ ] aggiungere azioni bulk soggette ai permessi.

### Creazione e modifica

- [x] generare il form dai `ContentTypeDefinition` tramite il contratto admin autenticato;
- [x] supportare campi testo, numero, booleano, date, select e multi-select;
- [x] collegare il campo rich text a TipTap con serializzazione JSON strutturata;
- [ ] integrare selettori media, relazioni, componenti e repeater con i rispettivi registri;
- [ ] supportare componenti e repeater del modello ibrido;
- [ ] validare lato client con gli stessi contratti TypeBox del server;
- [x] creare nuova pagina con titolo, slug, locale e documento iniziale;
- [x] salvare bozze tramite API e mostrare la versione corrente;
- [x] usare `expectedVersion` per il controllo ottimistico;
- [x] mostrare un conflitto di versione con messaggio di ricarica.

### Autosave, revisioni e workflow

- [x] implementare autosave con debounce e indicatore “salvato / salvataggio / errore”;
- [x] mostrare cronologia revisioni;
- [x] confrontare due revisioni in JSON strutturato;
- [x] ripristinare una revisione come nuova bozza;
- [ ] aggiungere anteprima autenticata con preview token;
- [x] implementare transizioni draft, review, published e archived;
- [x] implementare la transizione `scheduled` con istante ISO futuro;
- [x] richiedere conferma per pubblicazione e archiviazione;
- [x] gestire data e fuso orario per le pubblicazioni programmate;
- [ ] mostrare redirect creati dopo una modifica dello slug.
- [x] impostare una home per lingua e aprirla dalla route `/`.

### Localizzazione

- [ ] mostrare lo stato delle traduzioni per ogni contenuto;
- [x] creare una localizzazione a partire da una lingua esistente;
- [ ] indicare lingua richiesta, fallback e lingua predefinita `it-IT`;
- [ ] impedire la pubblicazione quando i campi obbligatori localizzati non sono validi;
- [x] aggiungere selettore lingua persistente nella pagina editor.

## P1 — media, template e tema

### Media library

- [ ] upload singolo e multiplo;
- [ ] drag & drop con progresso e annullamento;
- [ ] elenco con anteprima, tipo, dimensioni, peso e data;
- [ ] ricerca e filtri per MIME type;
- [ ] modifica metadati, alt text e titolo;
- [ ] selettore media integrato nell’editor contenuti;
- [ ] visualizzazione delle varianti generate dal plugin immagini;
- [ ] gestione eliminazione con controllo dei riferimenti.

### Template e temi

- [ ] elenco dei template installati e del tema attivo;
- [x] editor Monaco dei template pagina con controllo della versione al salvataggio;
- [x] validazione della sintassi Liquid prima del salvataggio;
- [ ] anteprima del template con dati di esempio;
- [ ] diff tra versioni del template;
- [ ] ripristino di una versione precedente;
- [ ] gestione asset CSS e metadati del tema;
- [ ] blocco delle modifiche ai template quando l’utente non possiede il permesso.

### Navigazione, tassonomie e redirect

- [ ] editor dei menu di navigazione;
- [ ] gestione tassonomie e termini;
- [ ] assegnazione termini ai contenuti;
- [ ] elenco e modifica dei redirect slug;
- [ ] verifica di conflitti tra slug, locale e content type.

## P1 — utenti, accesso e plugin

### Utenti e autorizzazioni

- [ ] elenco utenti e stato dell’invito;
- [ ] creazione, revoca e reinvio degli inviti;
- [ ] gestione ruoli configurabili;
- [ ] editor dei permessi granulari;
- [ ] gestione gruppi e assegnazione utenti;
- [ ] restrizioni per locale e content type;
- [ ] visualizzazione dei permessi effettivi dell’utente corrente;
- [ ] impedire nell’interfaccia azioni non autorizzate, mantenendo comunque il controllo server-side.

### Plugin

- [ ] elenco plugin installati, versione, integrità e stato;
- [ ] installazione e disinstallazione tramite package autorizzati;
- [ ] attivazione, disattivazione e aggiornamento;
- [ ] form di configurazione generati dallo schema del plugin;
- [ ] visualizzazione dei permessi richiesti prima dell’installazione;
- [ ] visualizzazione delle estensioni admin registrate dai plugin;
- [ ] gestione migrazioni e compatibilità API del plugin.

## P2 — amministrazione e operazioni

- [ ] impostazioni sito: nome, dominio, locale e fuso orario;
- [ ] configurazione fallback e redirect lingua;
- [ ] gestione chiavi e integrazioni esterne senza esporre segreti;
- [ ] audit log filtrabile ed esportabile;
- [ ] monitoraggio coda, job falliti e retry;
- [ ] gestione cache e invalidazioni manuali;
- [ ] backup, restore e verifica degli archivi;
- [ ] dry-run e storico dei deploy;
- [ ] health dashboard con metriche e tracing per utenti autorizzati;
- [ ] pagina diagnostica con versione core, schema DB e plugin installati.

## Qualità trasversale

- [ ] localizzare l’interfaccia con i18next;
- [ ] aggiungere formati data/ora coerenti con il fuso del sito;
- [ ] aggiungere test unitari ai componenti e agli hook principali;
- [ ] aggiungere test Playwright per login, CRUD, autosave e pubblicazione;
- [ ] verificare che nessun token, cookie o segreto finisca nei log;
- [ ] aggiungere telemetria per errori UI e operazioni lente;
- [ ] documentare ogni nuovo endpoint e permesso;
- [ ] aggiornare il contratto `@nodular/admin-sdk` per ogni modifica API;
- [ ] verificare CSP, CSRF, XSS nei template e sanitizzazione del rich text.

## Sequenza consigliata per il prossimo incremento

1. anteprima autenticata e dashboard editoriale;
2. ruoli e permessi nell’interfaccia;
3. media library;
4. impostazioni sito persistenti, incluso il fuso orario;
5. traduzioni e validazione localizzata avanzata.

## Definition of Done per ogni voce

- contratto TypeScript e schema TypeBox aggiornati;
- autorizzazione server-side verificata;
- stato loading, errore e vuoto gestito;
- test unitario e test e2e quando il flusso è critico;
- audit e log senza dati sensibili;
- documentazione aggiornata;
- comportamento verificato sia in memoria sia con PostgreSQL quando applicabile.
