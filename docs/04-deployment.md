# Despliegue y entornos

## Archivos de entorno

- **Plantilla versionada**: [`.env.example`](../.env.example) en la raíz del backend — copia a `.env` o `.env.production` y rellena valores reales.
- **Desarrollo**: `app.js` carga `./.env` cuando `NODE_ENV` no es `production`.
- **Producción**: carga `./.env.production`.

```bash
cp .env.example .env
# edita .env
```

No subas `.env` ni `.env.production` con secretos al repositorio.

## Base de datos

- **Desarrollo / local**: variables `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_DIALECT` (típicamente `postgres`).
- **Producción (Heroku u otro PaaS)**: si existen `NODE_ENV=production` y `DATABASE_URL`, `config/database.js` usa la URL con SSL.

### Migraciones

Las migraciones Sequelize están en `migrations/`, incluyendo la tabla `category_mappings` (`20250310000000-create-category-mappings.js`).

El proyecto incluye `sequelize-cli` como dependencia. Para ejecutar migraciones necesitas que `sequelize-cli` encuentre la configuración (por convención suele usarse un archivo `.sequelizerc` en la raíz del backend apuntando a `config/config.js` y a la carpeta `migrations`). Si aún no está configurado en tu clon:

1. Añade `.sequelizerc` según la documentación oficial de Sequelize CLI, **o**
2. Ejecuta los SQL equivalentes de cada migración en orden cronológico sobre tu base.

También existen scripts puntuales en `scripts/` (por ejemplo `run-migration.js` con `sync({ alter: true })`) pensados para entornos concretos; en producción se recomienda migraciones explícitas.

## Variables de entorno (referencia)

### Obligatorias según función

| Variable | Uso |
|----------|-----|
| `JWT_SECRET` | Firma de tokens JWT (auth usuario y admin) |
| `DATABASE_URL` o conjunto `DB_*` | Conexión PostgreSQL |
| `MARPICO_AUTH_TOKEN` | Sync Marpico (falla al instanciar el adapter si falta) |
| `CDO_AUTH_TOKEN` | Query param `auth_token` en API CDO |
| `PROMOOPCION_USER`, `PROMOOPCION_PASSWORD` | Body POST PromoOpción |
| `BOTON_PROMO_SHOPIFY_STORE_DOMAIN`, `BOTON_PROMO_SHOPIFY_API_VERSION`, `BOTON_PROMO_SHOPIFY_ACCESS_TOKEN` | GraphQL Shopify |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET_NAME` | Subida de imágenes (`AWS_S3_REGION` o región por defecto en código) |

### Infraestructura y CORS

| Variable | Uso |
|----------|-----|
| `PORT` | Puerto HTTP (Heroku lo inyecta) |
| `FRONTEND_URL` | Origen permitido adicional para Socket.io |
| `REDIS_URL` | Opcional: adapter Redis para Socket.io multi-instancia |
| `NODE_ENV` | `production` activa `.env.production` y `DATABASE_URL` |

### Correo y sitio

| Variable | Uso |
|----------|-----|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Nodemailer |
| `EMAIL_FROM`, `EMAIL_TO`, `EMAIL_CC` | Remitente y destinatarios |
| `SITE_URL`, `BASE_URL` | Enlaces en correos y sitemap |

### Otros

| Variable | Uso |
|----------|-----|
| `DEBUG` | Logs extra en algunos adapters |
| `CATALOGOS_SCRAPING_URL`, `CATALOGOS_CATEGORIES_URL` | Config legada en `config/config.js` (scrapers/scripts) |

## Heroku / PaaS

- **Build**: `npm install` (sin script `heroku-postbuild` en este paquete; el build es del frontend si está en otro repo o pipeline).
- **Start**: `npm start` → `node app.js`.
- Asegura **PostgreSQL** addon y que `DATABASE_URL` esté disponible.
- Si usas más de un dyno y necesitas Socket.io coherente, configura **Redis** y `REDIS_URL`.

## Comprobaciones post-despliegue

1. `GET` health indirecto: logs "Server running on port …" y "Connected to the database successfully."
2. Login admin y una sync de prueba en horario de baja carga.
3. Que el bucket S3 y las políticas IAM permitan `PutObject` desde el backend.

## Node.js

El `package.json` fija engines **Node 22.x** y **npm 10.x**; alinear el runtime del hosting con eso evita diferencias con Sharp, Puppeteer u otras dependencias nativas.
