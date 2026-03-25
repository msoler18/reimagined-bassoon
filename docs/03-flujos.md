# Flujos principales

## 1. Sincronización de una bodega (admin)

```mermaid
sequenceDiagram
  participant Admin as Panel admin
  participant API as Express POST /api/admin/sync/:provider
  participant Orch as Orchestrator
  participant Ad as Adapter
  participant PS as PersistenceService
  participant DB as PostgreSQL
  participant S3 as S3
  participant WS as Socket.io

  Admin->>API: POST + Bearer admToken
  API-->>Admin: 202 Accepted
  API->>WS: emit log (System)
  API->>Orch: run(provider, io) async
  Orch->>Ad: new Adapter(io)
  Ad->>Ad: fetch API proveedor
  loop Por producto
    Ad->>S3: ImageService (opcional)
    Ad->>PS: findOrCreateAndUpdateProduct(...)
    PS->>DB: Product + Categories + category_mappings
  end
  Ad->>WS: emit log (por evento)
  Ad->>WS: emit summary
```

Puntos clave:

- La respuesta HTTP **no espera** a que termine el sync (`202`), para evitar timeouts de proxy/load balancer.
- Los logs van por **WebSocket** al mismo origen configurado en el frontend (`REACT_APP_SOCKET_URL` o `REACT_APP_API_URL`).

## 2. Alta/actualización de producto en sync

```mermaid
flowchart TD
  A[Adapter obtiene raw del proveedor] --> B[Transform a canónico + categoryNames]
  B --> C[Imágenes: descarga y subida S3]
  C --> D[PersistenceService.findOrCreateAndUpdateProduct]
  D --> E[findOrCreate Product por reference]
  E --> F[Update campos si ya existía]
  D --> G[recordSeenProviderCategories]
  G --> H[_getMapping: JSON + BD]
  H --> I[_mapTaxonomies → categoryIds / subcategoryIds]
  I --> J[setCategories / setSubcategories]
```

## 3. Mapeo de categorías desde el admin (HTTP)

1. El admin lista mapeos: `GET /api/admin/category-mappings?provider=marpico`
2. Crea o actualiza: `POST` / `PUT` con `targetCategoryId` y opcionalmente `targetSubcategoryId`
3. En la **próxima sync**, esas filas se mezclan con el JSON y **tienen prioridad** sobre el archivo para la misma `providerCategoryKey`.

## 4. Cotización / correo (alto nivel)

El flujo depende de `routes/quotation.js` y utilidades en `utils/sendQuotationEmail.js` / Smart Coti: recepción de payload, validación y envío con configuración SMTP (`config/mailConfig.js` y variables de entorno).

## 5. Autenticación admin

1. `POST /api/admin/login` con credenciales → JWT
2. Rutas protegidas: header `Authorization: Bearer <token>`
3. El token se almacena en el frontend como `admToken` (localStorage) para sync, productos admin, reglas de precio y mapeos.
