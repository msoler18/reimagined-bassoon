# Mapeo de categorías (bodega → sitio)

Esta es la funcionalidad que permite que los productos sincronizados queden en la **taxonomía del sitio** (tablas `Categories` y `Subcategories`) aunque cada bodega envíe nombres distintos.

## Problema que resuelve

Cada proveedor usa su propia jerarquía o etiquetas (`"Accesorios de Escritorio"`, colecciones Shopify, etc.). El sitio público navega por slugs y nombres unificados. El mapeo traduce **clave de categoría en bodega** → **categoría y opcionalmente subcategoría del sitio**.

## Dos fuentes de verdad (combinadas)

### 1. Archivos JSON en `sync/mappings/`

Patrón de nombre: `{provider}_category_map.json`

Ejemplos: `marpico_category_map.json`, `promoopcion_category_map.json`, `cdo_category_map.json`, `catalogos_category_map.json`, `shopify_category_map.json`.

**Formato** de cada entrada:

```json
{
  "Nombre exacto de categoría en la bodega": {
    "targetCategory": "NOMBRE CATEGORÍA EN SITIO",
    "targetSubcategory": "NOMBRE SUBCATEGORÍA (opcional)"
  }
}
```

Los nombres de `targetCategory` / `targetSubcategory` deben existir en PostgreSQL (búsqueda **case-insensitive** por nombre en `PersistenceService._mapTaxonomies`).

### 2. Tabla `category_mappings` (base de datos)

Modelo Sequelize: `models/CategoryMapping.js`, tabla `category_mappings`.

| Campo | Descripción |
|-------|-------------|
| `provider` | `cdo`, `marpico`, `shopify`, `promoopcion`, `catalogos` |
| `providerCategoryKey` | Texto **exacto** como viene de la bodega (trim) |
| `targetCategoryId` | FK a `Categories.id`; `null` = visto en sync pero aún sin asignar |
| `targetSubcategoryId` | FK opcional a `Subcategories.id` |

**Índice único**: `(provider, providerCategoryKey)`.

Migración de creación: `migrations/20250310000000-create-category-mappings.js`.

### Prioridad de fusión

En `PersistenceService._getMapping`:

1. Se carga el JSON del proveedor (si el archivo existe).
2. Se cargan filas de BD con `targetCategoryId IS NOT NULL`.
3. **Resultado**: `{ ...fileMap, ...fromDb }` → la **BD sobrescribe** claves repetidas respecto al JSON.

Así se puede versionar un mapa base en Git y **ajustar en producción** sin redeploy.

## Registro automático de claves vistas

`PersistenceService.recordSeenProviderCategories(provider, categoryNames)`:

- Por cada nombre de categoría que llega en un producto durante el sync, hace `findOrCreate` en `category_mappings` con `targetCategoryId = null` si no existía.
- Efecto: en el panel admin aparecen filas **pendientes de mapear** después de sincronizar.

## Asignación durante el sync

`findOrCreateAndUpdateProduct`:

1. Persiste/actualiza el producto.
2. Llama a `recordSeenProviderCategories`.
3. Obtiene el mapa fusionado y ejecuta `_mapTaxonomies`:
   - Resuelve nombres de categoría/subcategoría destino a IDs (con caché en memoria por sync).
   - Si falta entrada o el nombre destino no existe en BD, añade mensajes al set `unmappedLog` (los adapters suelen loguear `Unmapped categories: [...]`).

4. `product.setCategories(categoryIds)` y `product.setSubcategories(subcategoryIds)` si hay IDs.

## API REST (admin)

Rutas en `routes/categoryMappings.js` (prefijo montado en `app.js` como `/api/admin/category-mappings`):

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/` | Lista; query opcional `?provider=marpico` |
| POST | `/` | Crea o actualiza si ya existe la pareja `(provider, providerCategoryKey)` |
| PUT | `/:id` | Actualiza `targetCategoryId` / `targetSubcategoryId` |
| DELETE | `/:id` | Elimina el mapeo |

Todas requieren **JWT admin** (`authMiddleware`).

Contrato de cuerpo (creación): `provider`, `providerCategoryKey`, `targetCategoryId`, `targetSubcategoryId` opcional.

Validaciones destacadas (controlador):

- `targetSubcategoryId` debe pertenecer a la categoría padre indicada.

## Frontend admin

La pantalla `AdminCategoryMappingsPage` (en el repo del frontend) consume:

- `GET /api/admin/products/taxonomies` — árbol categorías + subcategorías para los desplegables
- `GET/POST/PUT/DELETE` sobre `/api/admin/category-mappings`

Flujo operativo recomendado para un nuevo desarrollador:

1. Ejecutar sync de un proveedor.
2. Abrir mapeos, filtrar por bodega.
3. Completar `targetCategoryId` (y subcategoría si aplica) para filas con categoría bodega sin asignar.
4. Volver a ejecutar sync (o esperar la próxima) para que los productos enlacen las relaciones `ProductCategory` / `ProductSubcategory`.

## Diagrama del flujo de mapeo

```mermaid
flowchart LR
  subgraph ingest [Sync]
    A[categoryNames del adapter]
  end

  subgraph persist [PersistenceService]
    B[recordSeenProviderCategories]
    C[_getMapping JSON + BD]
    D[_mapTaxonomies]
    E[setCategories / setSubcategories]
  end

  DB_JSON[(JSON en repo)]
  DB_PG[(category_mappings + Categories)]

  A --> B
  B --> DB_PG
  A --> C
  DB_JSON --> C
  DB_PG --> C
  C --> D
  D --> E
```

## Casos borde

- **Nombre con espacios o mayúsculas**: la clave en BD debe coincidir con lo que envía el adapter (tras `trim`). Si la bodega cambia el texto, hace falta un nuevo mapeo o actualizar `providerCategoryKey`.
- **Subcategoría sin categoría coherente**: el API rechaza combinaciones inválidas.
- **Catálogos**: el adapter tiene lógica propia `mapCategory` además del flujo global; revisar logs si la taxonomía no cuadra.
