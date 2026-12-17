# Contratto dei plugin

## Manifest minimo

```json
{
  "name": "@nodular/plugin-example",
  "version": "1.0.0",
  "nodular": {
    "pluginApiVersion": "^1.0.0",
    "adminApiVersion": "^1.0.0",
    "permissions": ["content:read"],
    "adminExtensions": []
  },
  "main": "./dist/index.js",
  "admin": "./dist/admin.js"
}
```

## Lifecycle

```text
discover → validate → load → configure → register → start → stop
```

L’installazione non implica attivazione. Il core verifica versione, integrità, dipendenze, capability, migrazioni e compatibilità prima dell’attivazione.

## Registrazioni consentite

```ts
type PluginRegistration = {
  functions?: LiquidFunction[]
  components?: ComponentDefinition[]
  hooks?: HookDefinition[]
  routes?: RouteDefinition[]
  services?: ServiceDefinition[]
  contentTypes?: ContentTypeDefinition[]
  fields?: FieldDefinition[]
  migrations?: MigrationDefinition[]
  events?: EventHandlerDefinition[]
}
```

Il plugin non può sostituire arbitrariamente il renderer, il router, il container, la sicurezza o il workflow del core.

## Hook

Gli hook ricevono un contesto controllato e restituiscono un risultato. Gli oggetti condivisi non vengono modificati liberamente.

```ts
type Hook<T> = (context: Readonly<T>) => Promise<T>
```

Gli hook osservativi non alterano il flusso. Gli hook trasformativi dichiarano ordine, timeout e possibilità di interrompere il workflow.

## Capability

Esempi:

```text
content:read
content:write
media:read
media:write
network:external
admin:content-editor
admin:settings
```

Le capability sono verificate all’attivazione e applicate durante l’esecuzione. La configurazione sensibile è cifrata nel database.

## Admin extension

Le estensioni React sono moduli ESM caricati tramite SDK ufficiale e possono registrarsi solo in slot autorizzati:

```text
admin:sidebar
admin:dashboard
admin:content-editor
admin:settings
```

## Compatibilità

Il plugin API e l’admin API sono versionati separatamente. Le breaking change richiedono una major version; le deprecazioni devono avere una migration guide.

## Regole di sicurezza

- plugin trusted nel primo MVP;
- nessuna attivazione automatica dopo installazione;
- lockfile e verifica di integrità obbligatori;
- migrazioni eseguite con lock e backup;
- errori isolati e tracciati con plugin, hook e requestId.
