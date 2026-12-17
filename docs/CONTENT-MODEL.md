# Modello dei contenuti

## Gerarchia

```text
ContentType
  └── ContentEntry
        └── LocalizedVersion
              └── Revision
                    └── ComponentTree
```

Ogni entità usa UUIDv7. Le date sono salvate in UTC; il fuso orario del sito è configurabile.

## Content type

Un content type definisce:

- nome e versione dello schema;
- campi e validazioni;
- localizzabilità;
- relazioni;
- tassonomie;
- permessi e ownership;
- esposizione API pubblica;
- migrazioni di schema.

Tipi di campo iniziali:

```text
text, richText, number, boolean, date, datetime,
select, multiSelect, media, relation, repeater, component
```

## Pagine e componenti

Le pagine combinano dati strutturati e un albero di blocchi:

```json
{
  "type": "page",
  "slug": "chi-siamo",
  "locale": "it-IT",
  "blocks": [{ "component": "hero", "props": { "title": "Chi siamo" } }]
}
```

Il JSON TipTap viene usato per il rich text. L’HTML è prodotto dal renderer tramite nodi autorizzati e sanitizzazione server-side.

## Localizzazione

- lingua predefinita: `it-IT`;
- URL localizzati: `/it/chi-siamo`;
- slug indipendenti per lingua;
- fallback configurabile, inizialmente verso `it-IT`;
- stato e revisioni indipendenti per localizzazione;
- lingue attive configurabili per installazione.
- una sola localizzazione pubblicata può essere marcata come home per ciascuna lingua;
- la route `/` renderizza la home della locale predefinita e applica il fallback del sito senza redirect;
- gli slug della locale predefinita non includono il codice lingua (`/chi-siamo`), mentre le altre lingue usano `/en-US/chi-siamo`.

## Revisioni e autosave

Le revisioni editoriali sono snapshot completi e immutabili. L’autosave è separato dalle revisioni e serve al recupero temporaneo dell’editor.

La pubblicazione verifica:

- campi obbligatori;
- relazioni;
- contenuti collegati;
- localizzazione;
- schema e componenti;
- permessi dell’utente.

## Relazioni

Le relazioni sono dichiarate dal content type. Ogni relazione può essere:

- `required`: blocca la pubblicazione;
- `optional`: omette il riferimento non disponibile;
- `fallback`: usa l’ultima versione pubblicata.

## API

Le API admin sono generate dagli schema. Le API pubbliche sono disponibili solo per content type esplicitamente esposti e non restituiscono bozze o campi sensibili.

Endpoint iniziali:

```text
POST  /api/admin/v1/content/:type
GET   /api/admin/v1/content/:type
GET   /api/admin/v1/content/:type/:id
PATCH /api/admin/v1/content/:type/:id
DELETE /api/admin/v1/content/:type/:id
POST  /api/admin/v1/content/:type/:id/autosave
POST  /api/admin/v1/content/:type/:id/transition
PATCH /api/admin/v1/content/:type/:id/slug
GET   /api/admin/v1/content/types
GET   /api/admin/v1/site/context
GET   /api/public/v1/content/:type/:locale/:slug
```

Gli aggiornamenti richiedono `expectedVersion`; in caso di conflitto il server restituisce `409 VERSION_CONFLICT`.
