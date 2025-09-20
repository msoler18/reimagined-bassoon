/**
 * @file orchestrator.js
 * @description Central module to trigger synchronization tasks for different providers.
 */

const CdoAdapter = require('./adapters/CdoAdapter');
const MarpicoAdapter = require('./adapters/MarpicoAdapter');
const ShopifyAdapter = require('./adapters/ShopifyAdapter');
const PromoopcionAdapter = require('./adapters/PromoopcionAdapter');
const CatalogosAdapter = require('./adapters/CatalogosAdapter');

class Orchestrator {
    static async run(provider, io) {
        const socket = io; // La instancia de socket.io
        let adapter;

        console.log(`[Orchestrator] Received request to sync provider: ${provider}`);

        try {
            switch (provider.toLowerCase()) {
                case 'cdo':
                    adapter = new CdoAdapter(socket);
                    break;
                case 'marpico':
                    adapter = new MarpicoAdapter(socket);
                    break;
                case 'shopify':
                    adapter = new ShopifyAdapter(socket);
                    break;
                case 'promoopcion':
                    adapter = new PromoopcionAdapter(socket);
                    break;
                case 'catalogos':
                    adapter = new CatalogosAdapter(socket);
                    break;
                default:
                    console.error(`[Orchestrator] Unknown provider: ${provider}`);
                    if (socket) {
                         socket.emit('log', { provider: 'System', message: `Proveedor desconocido: ${provider}`, level: 'error', timestamp: new Date().toISOString() });
                    }
                    return;
            }

            // Si el adaptador se instanció correctamente, lo ejecutamos.
            if (adapter) {
                await adapter.synchronize();
                console.log(`[Orchestrator] Synchronization finished for ${provider}.`);
            }

        } catch (error) {
            // Este catch robusto atrapará cualquier error que ocurra durante la instanciación o la sincronización.
            console.error(`[Orchestrator] A critical error occurred during the orchestration for ${provider}:`, error);
            if (socket) {
                 socket.emit('log', {
                    provider: provider,
                    message: `Error crítico en la orquestación: ${error.message}`,
                    level: 'error',
                    timestamp: new Date().toISOString()
                });
            }
        }
    }
}

module.exports = Orchestrator;