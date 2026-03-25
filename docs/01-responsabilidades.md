# Responsabilidades del backend

## Rol en el producto

El backend es la **fuente de verdad** del catálogo unificado: recibe datos de varias bodegas proveedoras, los normaliza, los guarda en PostgreSQL, sube imágenes a **Amazon S3** y expone una **API REST** consumida por el frontend público y el panel de administración.

## Lo que el backend sí hace

- **Catálogo**: CRUD lógico de productos, categorías y subcategorías; listados paginados y búsqueda para el sitio y para admin.
- **Sincronización (sync)** por proveedor: descarga desde APIs externas (o flujos asociados), transforma a un **formato canónico** (`reference`, `title`, `variations`, `price`, `description`, `warehouse`, `image_files`, etc.) y persiste vía `PersistenceService`.
- **Taxonomía y mapeo**: asocia categorías que envía cada bodega a las categorías/subcategorías del sitio, usando archivos JSON en `sync/mappings/` y registros en la tabla `category_mappings` (la BD tiene prioridad sobre el JSON para la misma clave).
- **Tiempo real en sync**: emite eventos **Socket.io** (`log`, `summary`) para que el panel admin muestre progreso sin bloquear la petición HTTP.
- **Autenticación**: JWT para usuarios del sitio (`/api/auth`) y para administradores (`/api/admin/login` + middleware en rutas protegidas).
- **Cotizaciones y correo**: recepción de solicitudes y envío de notificaciones según configuración SMTP/SendGrid (según utilidades usadas).
- **Reglas de precio**: soporte en modelo y rutas admin para reglas por proveedor (ver rutas `pricing-rules`).
- **Sitemap**: generación de rutas para SEO (según `BASE_URL` / configuración).

## Lo que el backend no debe asumir

- **UI, SEO de páginas, rutas del SPA**: corresponden al frontend.
- **Credenciales en el cliente**: tokens y secretos solo en el servidor y en variables de entorno.
- **Lógica de presentación de precios al usuario final**: el frontend puede combinar precio de bodega con reglas; el backend persiste datos base y reglas configurables.

## Límites entre backend y frontend

| Tema | Backend | Frontend |
|------|---------|----------|
| Origen de datos de catálogo | APIs, sync, PostgreSQL | Consume REST, muestra listas y fichas |
| Sincronización | Orquestador + adapters + Socket.io | Pantalla Sync: POST + socket cliente |
| Mapeo de categorías | Persistencia, API `/api/admin/category-mappings` | Pantalla Admin Category Mappings |
| Imágenes | Descarga, procesamiento, S3 | URLs públicas (`REACT_APP_S3_BASE_URL` + nombre de archivo) |

## Módulos que un nuevo desarrollador debe conocer primero

1. `app.js` — Rutas montadas y Socket.io  
2. `sync/orchestrator.js` — Selección de adapter por proveedor  
3. `sync/services/PersistenceService.js` — Unificación de producto + mapeo taxonómico  
4. `routes/adminSync.js` — Inicio de sync en segundo plano (HTTP 202)  
