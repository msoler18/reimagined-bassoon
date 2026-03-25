# Integración con APIs de bodegas

Este documento describe **cómo el backend consume** cada fuente de datos de proveedores. El código vivo está en `sync/adapters/` y el punto de entrada es `sync/orchestrator.js`.

## Convenciones comunes

- **Identificador en URL de sync**: `cdo`, `marpico`, `promoopcion`, `catalogos`, `shopify` (minúsculas en `POST /api/admin/sync/:provider`).
- **Nombre interno `provider`** en base de datos para mapeos: el mismo string en minúsculas (`PersistenceService`, `CategoryMapping.provider`).
- Tras transformar datos, cada adapter llama a `PersistenceService.findOrCreateAndUpdateProduct(providerName, canonicalProduct, categoryNames, taxonomyCache, unmappedCategories)`.
- **Imágenes**: `ImageService.processAndUploadFromUrl` descarga, procesa y sube a S3; en BD se guardan nombres de archivo en `image_files`.

---

## 1. Marpico

**Archivo**: `sync/adapters/MarpicoAdapter.js`

### API

- **Base URL**: `https://apipromocionales.marpico.co/api`
- **Endpoints** (constantes `CONFIG.API.ENDPOINTS`):
  - `GET/POST` según implementación sobre `/inventarios/materialesAPI` (listado de materiales/productos)
  - Detalle por producto: `/inventarios/materialesAPIByProducto`
- **Autenticación**: header `Authorization: Api-Key <token>`
- **Variable de entorno**: `MARPICO_AUTH_TOKEN` (obligatoria; el constructor lanza error si falta)

### Comportamiento

- Cliente **axios** con timeout alto, límites de tamaño de respuesta amplios y **reintentos** con backoff exponencial ante fallos de red.
- Procesamiento por **lotes** (`BATCH_SIZE`, delays entre lotes) para contener memoria en catálogos grandes.
- Transformación:
  - `reference` ← `familia` (identificador de familia de producto)
  - `title` ← `descripcion_comercial` o `familia`
  - Variaciones y stock desde **materiales** (`color_nombre` / `variedad`, precio, stock)
  - Categorías extraídas de la jerarquía del payload (`extractCategories`)
  - Imágenes desde `productInfo.imagenes` (filtradas y normalizadas)
- `warehouse`: cadena fija `'Marpico'`

### Categorías para mapeo

Se pasan los nombres que devuelve el adapter en `categoryNames`; deben existir entradas en `sync/mappings/marpico_category_map.json` y/o en `category_mappings` para asignar `Categories` / `Subcategories` del sitio.

---

## 2. PromoOpción (Promocionales en línea)

**Archivo**: `sync/adapters/PromoopcionAdapter.js`

### API

- **Productos**: `POST https://promocionalesenlinea.net/api/all-products`
- **Stocks**: `POST https://promocionalesenlinea.net/api/all-stocks`
- **Cuerpo**: credenciales en JSON (mismo usuario/contraseña para ambos cuerpos, definidos por separado en código como `productsPayload` y `stocksPayload`).
- **Variables de entorno**: `PROMOOPCION_USER`, `PROMOOPCION_PASSWORD`
- **Timeout axios**: 300000 ms (5 minutos) y `maxContentLength` / `maxBodyLength` ilimitados (catálogos grandes).

### Flujo

1. `fetchAndCacheStock`: lee `response.data.Stocks`, indexa por `Material` (SKU) y **suma** stock si hay duplicados.
2. `POST` a productos: acepta varias formas de respuesta documentadas en código:
   - `{ success: false, ... }` → error
   - `{ response: [...] }` → lista de productos (caso esperado)
   - Array directo o `{ data: [...] }` como alternativas.

### Modelo de producto PromoOpción

- Producto padre con `skuPadre`, `nombrePadre`, `descripcion`, `categorias`, `subCategorias`, `hijos[]`, imágenes padre/hijo.
- Solo hijos con `estatus === '1'` se consideran activos.
- `transform` construye:
  - `variations`: clave `variant.color`, valor stock desde `stockMap` por `skuHijo`
  - `categoryNames`: array con `categorias` y `subCategorias` (limpieza de comas finales)
- `warehouse`: `'PromoOpcion'` (nombre mostrado en logs: `PromoOpcion`)

### Archivo de mapeo

`sync/mappings/promoopcion_category_map.json` (más filas en BD si aplica).

---

## 3. CDO (CDO Promocionales)

**Archivo**: `sync/adapters/CdoAdapter.js`

### API

- **Base URL**: `http://api.colombia.cdopromocionales.com/v1`
- **Listado**: `GET /products` con query `auth_token=<token>`
- **Variable de entorno**: `CDO_AUTH_TOKEN`

### Particularidades

- La API puede devolver **varias filas** por el mismo producto base (variantes separadas). El adapter **agrupa** por una referencia base (`_getBaseReference`): intenta quitar sufijos de color conocidos del código.
- Cada grupo agrega variantes, imágenes (`picture`, `detail_picture`) y stock por color.
- `warehouse`: `'CDO'`

### Mapeo

`sync/mappings/cdo_category_map.json` + BD.

---

## 4. Catálogos Promocionales (API Cataprom)

**Archivo**: `sync/adapters/CatalogosAdapter.js`

### API

- **Base URL**: `https://api.cataprom.com/rest`
- **Rutas típicas** (plantillas en `CONFIG.API.ENDPOINTS`):
  - `/categorias`
  - `/categorias/{id}/productos`
  - `/productos/{referencia}`, `/productos/{id}`
  - `/stock/{referencia}`

### Cliente HTTP

- Axios con **proxy HTTP** configurado en código (servicio tipo Fixie) y `httpsAgent` con `rejectUnauthorized: false` para sortear restricciones de red en el entorno donde se desplegó originalmente.

**Importante (seguridad y mantenimiento)**: las credenciales del proxy están embebidas en el repositorio. Se recomienda **externalizarlas a variables de entorno**, rotar credenciales si el código fue expuesto, y documentar el motivo del proxy (IP fija, firewall del proveedor, etc.).

### Lógica de negocio destacada

- Recorre categorías y productos con paginación/lotes.
- Incluye `mapCategory` local que usa `sync/mappings/catalogos_category_map.json` con coincidencia exacta, case-insensitive y parcial; fallback a categoría por defecto del mapa.
- Además, `PersistenceService` aplica el **mismo sistema global** de JSON + `category_mappings` para el `provider` `catalogos`.

---

## 5. Shopify — Botón Promo

**Archivo**: `sync/adapters/ShopifyAdapter.js`

### API

- **GraphQL Admin API**: `POST https://<BOTON_PROMO_SHOPIFY_STORE_DOMAIN>/admin/api/<BOTON_PROMO_SHOPIFY_API_VERSION>/graphql.json`
- **Header**: `X-Shopify-Access-Token: <token>`
- **Variables de entorno**:
  - `BOTON_PROMO_SHOPIFY_STORE_DOMAIN`
  - `BOTON_PROMO_SHOPIFY_API_VERSION`
  - `BOTON_PROMO_SHOPIFY_ACCESS_TOKEN`

### Consulta

- Query paginada `getProducts` (20 productos por página) con `variants`, `images`, `collections`, `productType`.
- `reference` en canónico: `handle` de Shopify.
- `warehouse`: `'Boton Promo'` (logs con prefijo `[Boton Promo]`).
- `categoryNames`: `productType` + títulos de colecciones.

### Mapeo

`sync/mappings/shopify_category_map.json` + BD (`provider` = `shopify`).

---

## Scrapers (legado)

En `scrapper/` hay servicios basados en **Puppeteer** / scraping directo (PromoOpción, Marpico, CDO, Catálogos, Esferos, etc.) y `npm run scrapper` ejecuta `scrapper/index.js`, que en el estado actual del repo puede invocar un scraper concreto.

**Recomendación**: para operación normal del catálogo usar los **adapters de API** y el panel de sync; los scrapers son herramientas auxiliares o históricas y pueden requerir credenciales o interacción manual según el archivo.

---

## Scripts de apoyo

En `scripts/` existen utilidades para inspeccionar categorías por proveedor, por ejemplo:

- `getMarpicoCategories.js`, `getPromoopcionCategories.js`, `getCdoCategories.js`, `getCatalogosCategories.js`, `getShopifyCategories.js`

Útiles para alimentar o revisar los JSON de `sync/mappings/` antes de pasar a mapeo en BD.

---

## Resumen de variables por proveedor

| Proveedor | Variables principales |
|-----------|------------------------|
| Marpico | `MARPICO_AUTH_TOKEN` |
| PromoOpción | `PROMOOPCION_USER`, `PROMOOPCION_PASSWORD` |
| CDO | `CDO_AUTH_TOKEN` |
| Catálogos | Proxy en código (migrar a env); API REST pública según contrato Cataprom |
| Shopify | `BOTON_PROMO_SHOPIFY_*` |
