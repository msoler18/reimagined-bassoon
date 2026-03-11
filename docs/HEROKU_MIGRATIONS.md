# Ejecutar migraciones en Heroku

## 1. Conectarte a Heroku

```bash
heroku login
```

Abre el navegador, inicia sesión y vuelve al terminal.

## 2. Ir al directorio del backend y apuntar a tu app

```bash
cd backend/en-stock-backend
heroku git:remote -a TU_APP_BACKEND
```

Sustituye `TU_APP_BACKEND` por el nombre de tu app de backend en Heroku (ej. `en-stock-api`).

Si ya tienes el remote configurado, no hace falta este paso.

## 3. Ejecutar las migraciones

Heroku inyecta `DATABASE_URL` en el dyno. Sequelize-cli usa el entorno `production` de `config/config.js`, que lee esa variable.

```bash
heroku run "NODE_ENV=production npx sequelize-cli db:migrate" -a TU_APP_BACKEND
```

O, si estás en el directorio del backend y el remote `heroku` apunta a esa app:

```bash
heroku run "NODE_ENV=production npx sequelize-cli db:migrate"
```

## 4. Comprobar que corrió bien

```bash
heroku run "NODE_ENV=production npx sequelize-cli db:migrate:status" -a TU_APP_BACKEND
```

Deberías ver la migración `20250310000000-create-category-mappings.js` como "up".

## Resumen rápido (una vez configurado el remote)

```bash
cd backend/en-stock-backend
heroku run "NODE_ENV=production npx sequelize-cli db:migrate"
```

## Notas

- Si tu app de backend tiene otro nombre, usa siempre `-a nombre-de-tu-app`.
- Si `DATABASE_URL` no está definida (sin add-on Postgres), las migraciones fallarán; añade el add-on con `heroku addons:create heroku-postgresql:mini` (o el plan que uses).
