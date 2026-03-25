# Arquitectura del backend

## Visión general

```mermaid
flowchart TB
  subgraph clients [Clientes]
    WEB[Frontend SPA]
    ADMIN[Panel admin]
  end

  subgraph server [Node.js - app.js]
    EXP[Express REST]
    IO[Socket.io]
  end

  subgraph sync [Capa de sincronización]
    ORCH[Orchestrator]
    ADP[Adapters: CDO / Marpico / PromoOpción / Catalogos / Shopify]
    PS[PersistenceService]
    IMG[ImageService → S3]
  end

  DB[(PostgreSQL)]
  S3[(AWS S3)]

  WEB --> EXP
  ADMIN --> EXP
  ADMIN --> IO

  EXP --> ORCH
  IO --> ORCH
  ORCH --> ADP
  ADP --> PS
  ADP --> IMG
  PS --> DB
  IMG --> S3
```

## Capas

1. **HTTP / WebSocket**: Express monta prefijos `/api/...`; Socket.io comparte el mismo servidor HTTP (`http.createServer(app)`).
2. **Rutas**: Archivos en `routes/` delegan en controladores; las rutas admin usan `middlewares/authMiddleware.js` (JWT).
3. **Modelos**: Sequelize en `models/`; relaciones en `models/associations.js`.
4. **Sync**: Cada **adapter** conoce un proveedor concreto (URLs, auth, forma del JSON) y llama a `PersistenceService.findOrCreateAndUpdateProduct` con un producto ya normalizado y una lista de nombres de categoría provenientes de la bodega.

## Formato canónico de producto (sync)

Los adapters convergen hacia un objeto similar a:

- `reference`: identificador estable único (SKU padre, código, handle Shopify, etc.)
- `title`, `description`, `slug` (opcional; si falta se genera con `slugify`)
- `variations`: objeto `{ "Color o variante": stockNumero }`
- `price`: JSON, típicamente `{ "Precio": "..." }`
- `warehouse`: nombre legible de la bodega
- `image_files`: array de nombres de archivo subidos a S3
- `image_count`

## Mapeo de categorías (resumen)

`PersistenceService` combina:

- `{provider}_category_map.json` bajo `sync/mappings/`
- Filas en `category_mappings` con `targetCategoryId` no nulo (BD **sobrescribe** claves duplicadas del JSON)

Ver [06-mapeo-categorias.md](06-mapeo-categorias.md).

## Socket.io y escalado

- **Un solo dyno / instancia**: no hace falta Redis; los eventos son locales al proceso.
- **Varias instancias** (p. ej. Heroku con más de un dyno): si existe `REDIS_URL`, la app intenta usar `@socket.io/redis-adapter` para broadcast entre procesos.

## Seguridad (recordatorio)

- JWT firmado con `JWT_SECRET`.
- CORS abierto en Express (`app.use(cors())`); el control de acceso a operaciones sensibles es por **token admin** en rutas `/api/admin/...`.
- No versionar `.env` ni credenciales; revisar [05-apis-bodegas.md](05-apis-bodegas.md) respecto a proxies y tokens.
