# Documentación del backend — Índice

Documentación en español para desarrolladores que continúen el proyecto **En Stock** (backend).

**Variables de entorno**: plantilla en [`.env.example`](../.env.example); instrucciones en el [README principal](../README.md) y en [04-deployment.md](04-deployment.md).

| Documento | Contenido |
|-----------|-----------|
| [01-responsabilidades.md](01-responsabilidades.md) | Qué hace el backend y qué no hace |
| [02-arquitectura.md](02-arquitectura.md) | Capas, módulos principales, diagramas |
| [03-flujos.md](03-flujos.md) | Flujos de sincronización, cotización, admin |
| [04-deployment.md](04-deployment.md) | Entornos, variables de entorno, base de datos, Heroku/Socket.io |
| [05-apis-bodegas.md](05-apis-bodegas.md) | **Detalle de integración** con Marpico, PromoOpción, CDO, Catálogos Promocionales, Shopify (Botón Promo) |
| [06-mapeo-categorias.md](06-mapeo-categorias.md) | **Mapeo categorías bodega → sitio** (BD, JSON, admin, `PersistenceService`) |

## Orden sugerido de lectura

1. Responsabilidades y arquitectura  
2. APIs de bodegas y mapeo de categorías (si vas a tocar sync)  
3. Flujos y deployment antes de desplegar o depurar producción  

## Código fuente de referencia

Los archivos citados en estos documentos viven bajo `backend/en-stock-backend/` (raíz del paquete npm).
