# En Stock — Backend

API Node.js (Express 5) para el catálogo **Promocionales en Stock**: productos, cotizaciones, administración, sincronización con bodegas proveedoras y almacenamiento de imágenes en S3.

## Requisitos

- **Node.js** 22.x (ver `engines` en `package.json`)
- **npm** 10.x
- **PostgreSQL** (local o servicio gestionado)
- Cuentas/credenciales de bodegas y AWS según las funciones que vayas a usar

## Variables de entorno

En la raíz del backend existe **[`.env.example`](.env.example)** con todas las variables reconocidas por el código, agrupadas y comentadas.

1. Copia el ejemplo a tu entorno local:
   ```bash
   cp .env.example .env
   ```
2. Edita `.env` con valores reales (secretos, URL de base de datos, tokens de bodegas, AWS, etc.).
3. En **producción**, `app.js` carga `.env.production` cuando `NODE_ENV=production`. Puedes partir del mismo ejemplo:
   ```bash
   cp .env.example .env.production
   ```

No subas `.env` ni `.env.production` con secretos al repositorio. La referencia detallada por categoría sigue en [docs/04-deployment.md](docs/04-deployment.md).

## Puesta en marcha rápida

```bash
cd backend/en-stock-backend
npm install
cp .env.example .env   # y edita .env
```

```bash
npm run dev
```

El servidor escucha en el puerto definido por `PORT` (por defecto **3000**).

## Scripts npm

| Script | Descripción |
|--------|-------------|
| `npm start` | Producción: `node app.js` |
| `npm run dev` | Desarrollo con nodemon |
| `npm run scrapper` | Ejecuta el scraper legacy (`scrapper/index.js`) — ver documentación |
| `npm run scrapperCat` | Utilidad de categorías del scraper |
| `npm run thumb` | Generación de miniaturas (`scripts/generateThumbnails.js`) |

## Documentación

Toda la documentación técnica en español está en la carpeta **[docs/](docs/README.md)**:

- Responsabilidades del backend
- Arquitectura y flujos (diagramas)
- Despliegue y variables de entorno
- Consumo de APIs de bodegas (Marpico, PromoOpción, CDO, Catálogos, Shopify)
- Mapeo de categorías (funcionalidad reciente)

## Estructura relevante

- `app.js` — Arranque HTTP + Express + Socket.io
- `routes/` — Rutas REST
- `sync/` — Orquestador y adapters por proveedor
- `sync/services/` — Persistencia e imágenes
- `sync/mappings/` — JSON de mapeo de categorías (complemento a BD)
- `models/` — Modelos Sequelize
- `migrations/` — Migraciones de base de datos

## Licencia

ISC (ver `package.json`).
